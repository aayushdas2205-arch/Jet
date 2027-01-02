package com.jet3d.game

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import androidx.webkit.WebViewAssetLoader
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import org.json.JSONObject
import java.io.FileInputStream
import java.io.IOException

class MainActivity : AppCompatActivity() {

    companion object {
        private const val WEB_CLIENT_ID =
            "344964970798-jhrdrcl7hor8ujdd1is37qj06it8083a.apps.googleusercontent.com"
    }

    private var webView: WebView? = null
    private lateinit var otaUpdater: OtaUpdater
    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var credentialManager: CredentialManager
    private val mainHandler = Handler(Looper.getMainLooper())
    private var updateReadyVersion: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        applyImmersiveMode()

        otaUpdater = OtaUpdater(this)
        credentialManager = CredentialManager.create(this)

        val otaPathHandler = WebViewAssetLoader.PathHandler { rawPath ->
            val relPath = rawPath.trimStart('/').ifEmpty { "index.html" }
            val mime = guessMime(relPath)
            val headers = mapOf("Cache-Control" to "no-store")

            // 1. Serve verified OTA bundle file if present
            val otaFile = otaUpdater.hasActiveOtaFile(relPath)
            if (otaFile != null) {
                return@PathHandler try {
                    WebResourceResponse(mime, "UTF-8", 200, "OK", headers, FileInputStream(otaFile))
                } catch (_: IOException) {
                    null
                }
            }

            // 2. Fallback cleanly to built-in APK asset bundle
            try {
                val stream = assets.open("www/$relPath")
                WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream)
            } catch (_: IOException) {
                null
            }
        }

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/www/", otaPathHandler)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        createAndAttachWebView()

        // Silent background OTA check 1.8s after launch so startup stays instantaneous
        mainHandler.postDelayed({ triggerOtaCheck(manual = false) }, 1800)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = webView ?: run {
                    finish()
                    return
                }
                wv.evaluateJavascript(
                    """
                    (function() {
                      var pauseModal = document.getElementById('pauseOverlay');
                      var hangarModal = document.getElementById('hangarOverlay');
                      var hud = document.getElementById('hud');
                      var cp = document.getElementById('checkpointOverlay');
                      if (hangarModal && !hangarModal.classList.contains('hidden')) {
                        document.getElementById('btnHangarClose')?.click();
                        return 'handled';
                      }
                      if (pauseModal && !pauseModal.classList.contains('hidden')) {
                        document.getElementById('btnResume')?.click();
                        return 'handled';
                      }
                      if (cp && !cp.classList.contains('hidden')) {
                        return 'handled';
                      }
                      if (hud && !hud.classList.contains('hidden')) {
                        var btn = document.getElementById('btnPause');
                        if (btn) { btn.click(); return 'handled'; }
                      }
                      return 'exit';
                    })();
                    """.trimIndent()
                ) { result ->
                    if (result == "\"exit\"" || result == "null") {
                        finish()
                    }
                }
            }
        })
    }

    private fun triggerOtaCheck(manual: Boolean) {
        otaUpdater.checkAndDownloadAsync { result ->
            mainHandler.post {
                if (result.status == "updated") {
                    updateReadyVersion = result.version
                }
                val payload = JSONObject().apply {
                    put("status", result.status)
                    put("version", result.version)
                    put("build", result.build)
                    put("downloadedFiles", result.downloadedFiles)
                    put("message", result.message)
                    put("manual", manual)
                }.toString()
                webView?.evaluateJavascript(
                    "window.onJetOtaEvent && window.onJetOtaEvent($payload);",
                    null
                )
            }
        }
    }

    private fun emitAuthEvent(payload: JSONObject) {
        mainHandler.post {
            val json = payload.toString()
            webView?.evaluateJavascript(
                "window.onJetNativeAuthEvent && window.onJetNativeAuthEvent($json);",
                null
            )
        }
    }

    private fun startNativeGoogleSignIn() {
        val signInOption = GetSignInWithGoogleOption.Builder(WEB_CLIENT_ID)
            .build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(signInOption)
            .build()

        val executor = ContextCompat.getMainExecutor(this)
        credentialManager.getCredentialAsync(
            this,
            request,
            null,
            executor,
            object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                override fun onResult(result: GetCredentialResponse) {
                    val credential = result.credential
                    if (credential is CustomCredential &&
                        credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                    ) {
                        try {
                            val token = GoogleIdTokenCredential.createFrom(credential.data).idToken
                            emitAuthEvent(JSONObject().apply {
                                put("status", "ok")
                                put("idToken", token)
                            })
                        } catch (e: Exception) {
                            emitAuthEvent(JSONObject().apply {
                                put("status", "error")
                                put("message", e.message ?: "Failed to read Google ID token")
                            })
                        }
                    } else {
                        emitAuthEvent(JSONObject().apply {
                            put("status", "error")
                            put("message", "Unexpected credential type returned")
                        })
                    }
                }

                override fun onError(e: GetCredentialException) {
                    val payload = JSONObject()
                    when (e) {
                        is GetCredentialCancellationException -> {
                            payload.put("status", "cancelled")
                        }
                        is NoCredentialException -> {
                            payload.put("status", "error")
                            payload.put(
                                "message",
                                "No Google Account available or APK SHA-1 not yet registered in Firebase."
                            )
                        }
                        else -> {
                            payload.put("status", "error")
                            payload.put("message", e.message ?: "Google Sign-In failed")
                        }
                    }
                    emitAuthEvent(payload)
                }
            }
        )
    }

    private fun clearNativeGoogleSignIn() {
        val executor = ContextCompat.getMainExecutor(this)
        credentialManager.clearCredentialStateAsync(
            ClearCredentialStateRequest(),
            null,
            executor,
            object : CredentialManagerCallback<Void?, ClearCredentialException> {
                override fun onResult(result: Void?) {}
                override fun onError(e: ClearCredentialException) {}
            }
        )
    }

    private inner class JetAuthBridge {
        @JavascriptInterface
        fun isAvailable(): Boolean = true

        @JavascriptInterface
        fun signIn() {
            mainHandler.post { startNativeGoogleSignIn() }
        }

        @JavascriptInterface
        fun signOut() {
            mainHandler.post { clearNativeGoogleSignIn() }
        }
    }

    private inner class JetOtaBridge {
        @JavascriptInterface
        fun getVersion(): String = otaUpdater.getCurrentVersion()

        @JavascriptInterface
        fun getBuild(): Int = otaUpdater.getCurrentBuild()

        @JavascriptInterface
        fun getPendingVersion(): String = updateReadyVersion ?: ""

        @JavascriptInterface
        fun checkForUpdate() {
            mainHandler.post { triggerOtaCheck(manual = true) }
        }

        @JavascriptInterface
        fun applyUpdate() {
            mainHandler.post {
                updateReadyVersion = null
                webView?.clearCache(true)
                webView?.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
            }
        }
    }

    private fun guessMime(path: String): String {
        return when {
            path.endsWith(".html", true) -> "text/html"
            path.endsWith(".css", true) -> "text/css"
            path.endsWith(".js", true) -> "application/javascript"
            path.endsWith(".json", true) -> "application/json"
            path.endsWith(".svg", true) -> "image/svg+xml"
            path.endsWith(".png", true) -> "image/png"
            path.endsWith(".jpg", true) || path.endsWith(".jpeg", true) -> "image/jpeg"
            path.endsWith(".webp", true) -> "image/webp"
            else -> "application/octet-stream"
        }
    }

    private fun openExternalUrl(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: Exception) {
            // No browser available
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createAndAttachWebView() {
        val wv = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#0d1624"))
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            isHapticFeedbackEnabled = false

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                useWideViewPort = true
                loadWithOverviewMode = true
                cacheMode = WebSettings.LOAD_DEFAULT
                allowFileAccess = false
                allowContentAccess = false
            }

            addJavascriptInterface(JetOtaBridge(), "JetOTA")
            addJavascriptInterface(JetAuthBridge(), "JetAuth")

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url
                    if (uri.host == "appassets.androidplatform.net") return false
                    if (uri.scheme == "https" || uri.scheme == "http") {
                        openExternalUrl(uri)
                    }
                    return true
                }

                override fun onRenderProcessGone(
                    view: WebView,
                    detail: RenderProcessGoneDetail
                ): Boolean {
                    (view.parent as? ViewGroup)?.removeView(view)
                    view.destroy()
                    webView = null
                    createAndAttachWebView()
                    return true
                }
            }
        }

        webView = wv
        setContentView(wv)
        wv.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
    }

    private fun applyImmersiveMode() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) applyImmersiveMode()
    }

    override fun onPause() {
        webView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
        applyImmersiveMode()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        webView?.let {
            (it.parent as? ViewGroup)?.removeView(it)
            it.destroy()
        }
        webView = null
        super.onDestroy()
    }
}

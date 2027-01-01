package com.jet3d.game

import android.annotation.SuppressLint
import android.graphics.Color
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
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.FileInputStream
import java.io.IOException

class MainActivity : AppCompatActivity() {

    private var webView: WebView? = null
    private lateinit var otaUpdater: OtaUpdater
    private lateinit var assetLoader: WebViewAssetLoader
    private val mainHandler = Handler(Looper.getMainLooper())
    private var updateReadyVersion: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        applyImmersiveMode()

        otaUpdater = OtaUpdater(this)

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
                    return request.url.host != "appassets.androidplatform.net"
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

package com.jet3d.game

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Delta over-the-air (OTA) web bundle updater for JET 3D.
 * Fetches ota-manifest.json from GitHub Pages, downloads ONLY changed files,
 * verifies SHA-256 hashes in a staging folder, and atomically swaps into active/.
 */
class OtaUpdater(private val context: Context) {

    companion object {
        const val BASE_URL = "https://aayushdas2205-arch.github.io/Jet/"
        const val MANIFEST_NAME = "ota-manifest.json"
        private const val CONNECT_TIMEOUT_MS = 8000
        private const val READ_TIMEOUT_MS = 15000
    }

    private val otaRoot = File(context.filesDir, "ota")
    val activeDir = File(otaRoot, "active")
    private val stagingDir = File(otaRoot, "staging")
    private val backupDir = File(otaRoot, "backup")
    private val checking = AtomicBoolean(false)

    data class UpdateResult(
        val status: String, // "up_to_date" | "updated" | "busy" | "error"
        val version: String,
        val build: Int,
        val downloadedFiles: Int = 0,
        val message: String = ""
    )

    fun readActiveManifest(): JSONObject? {
        val activeManifest = File(activeDir, MANIFEST_NAME)
        if (activeManifest.exists()) {
            runCatching { return JSONObject(activeManifest.readText(Charsets.UTF_8)) }
        }
        return readBundledManifest()
    }

    private fun readBundledManifest(): JSONObject? {
        return runCatching {
            context.assets.open("www/$MANIFEST_NAME").bufferedReader(Charsets.UTF_8).use {
                JSONObject(it.readText())
            }
        }.getOrNull()
    }

    fun getCurrentVersion(): String {
        return readActiveManifest()?.optString("version", "1.1.0") ?: "1.1.0"
    }

    fun getCurrentBuild(): Int {
        return readActiveManifest()?.optInt("build", 0) ?: 0
    }

    fun hasActiveOtaFile(relPath: String): File? {
        val f = safeChild(activeDir, relPath) ?: return null
        return if (f.exists() && f.isFile) f else null
    }

    /**
     * Checks and downloads any delta update on a background thread.
     */
    fun checkAndDownloadAsync(onResult: (UpdateResult) -> Unit) {
        if (!checking.compareAndSet(false, true)) {
            onResult(
                UpdateResult(
                    status = "busy",
                    version = getCurrentVersion(),
                    build = getCurrentBuild(),
                    message = "Already checking for updates…"
                )
            )
            return
        }

        Thread {
            try {
                onResult(performCheckAndDownload())
            } catch (e: Exception) {
                onResult(
                    UpdateResult(
                        status = "error",
                        version = getCurrentVersion(),
                        build = getCurrentBuild(),
                        message = e.message ?: "Offline or update check failed."
                    )
                )
            } finally {
                checking.set(false)
            }
        }.start()
    }

    private fun performCheckAndDownload(): UpdateResult {
        val ts = System.currentTimeMillis()
        val remoteText = httpGetBytes("$BASE_URL$MANIFEST_NAME?t=$ts").toString(Charsets.UTF_8)
        val remote = JSONObject(remoteText)
        val remoteBuild = remote.optInt("build", 0)
        val remoteVersion = remote.optString("version", "1.1.$remoteBuild")
        val remoteFiles = remote.optJSONArray("files")
            ?: return UpdateResult("error", getCurrentVersion(), getCurrentBuild(), message = "Invalid OTA manifest.")

        val local = readActiveManifest()
        val localBuild = local?.optInt("build", 0) ?: 0
        val localVersion = local?.optString("version", "") ?: ""

        // Compare build numbers and version string
        if (remoteBuild <= localBuild && remoteVersion == localVersion) {
            return UpdateResult(
                status = "up_to_date",
                version = localVersion.ifEmpty { remoteVersion },
                build = localBuild,
                message = "You're on the latest version ($remoteVersion)."
            )
        }

        // Build map of existing file SHA-256 hashes (from active OTA or bundled APK)
        val localHashes = mutableMapOf<String, String>()
        val localArr = local?.optJSONArray("files")
        if (localArr != null) {
            for (i in 0 until localArr.length()) {
                val obj = localArr.getJSONObject(i)
                localHashes[obj.getString("path")] = obj.getString("sha256")
            }
        }

        // Clean staging directory
        stagingDir.deleteRecursively()
        stagingDir.mkdirs()

        var downloadedCount = 0
        for (i in 0 until remoteFiles.length()) {
            val fObj = remoteFiles.getJSONObject(i)
            val relPath = fObj.getString("path")
            val expectedHash = fObj.getString("sha256").lowercase()
            val target = safeChild(stagingDir, relPath)
                ?: throw IllegalStateException("Unsafe OTA file path: $relPath")
            target.parentFile?.mkdirs()

            val knownMatch = localHashes[relPath]?.lowercase() == expectedHash
            var copied = false

            if (knownMatch) {
                // Copy unchanged file locally from active OTA or bundled APK assets
                val fromActive = safeChild(activeDir, relPath)
                if (fromActive != null && fromActive.exists()) {
                    FileInputStream(fromActive).use { inp ->
                        FileOutputStream(target).use { out -> inp.copyTo(out) }
                    }
                    copied = sha256(target) == expectedHash
                }
                if (!copied) {
                    copied = runCatching {
                        context.assets.open("www/$relPath").use { inp ->
                            FileOutputStream(target).use { out -> inp.copyTo(out) }
                        }
                        sha256(target) == expectedHash
                    }.getOrDefault(false)
                }
            }

            if (!copied) {
                // Download only the changed/missing file from GitHub Pages
                val data = httpGetBytes("$BASE_URL$relPath?v=$remoteBuild")
                FileOutputStream(target).use { it.write(data) }
                val actualHash = sha256(target)
                if (actualHash != expectedHash) {
                    stagingDir.deleteRecursively()
                    throw IllegalStateException("Checksum mismatch for $relPath")
                }
                downloadedCount++
            }
        }

        // Save verified manifest last inside staging
        File(stagingDir, MANIFEST_NAME).writeText(remote.toString(2) + "\n", Charsets.UTF_8)

        // Atomic swap: backup old active -> promote staging -> remove backup
        backupDir.deleteRecursively()
        if (activeDir.exists()) {
            if (!activeDir.renameTo(backupDir)) {
                throw IllegalStateException("Failed to prepare OTA backup directory.")
            }
        }
        if (!stagingDir.renameTo(activeDir)) {
            if (backupDir.exists()) backupDir.renameTo(activeDir)
            throw IllegalStateException("Failed to activate OTA update.")
        }
        backupDir.deleteRecursively()

        return UpdateResult(
            status = "updated",
            version = remoteVersion,
            build = remoteBuild,
            downloadedFiles = downloadedCount,
            message = "Update v$remoteVersion ready ($downloadedCount file${if (downloadedCount == 1) "" else "s"} updated)."
        )
    }

    private fun httpGetBytes(urlStr: String): ByteArray {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            useCaches = false
            setRequestProperty("Cache-Control", "no-cache")
            setRequestProperty("User-Agent", "JET-3D-Android-OTA/1.1")
        }
        return try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("HTTP $code fetching update.")
            }
            conn.inputStream.use { it.readBytes() }
        } finally {
            conn.disconnect()
        }
    }

    private fun safeChild(base: File, relPath: String): File? {
        if (relPath.startsWith("/") || relPath.contains("..")) return null
        val baseCanon = base.canonicalFile
        val child = File(baseCanon, relPath).canonicalFile
        val prefix = baseCanon.path + File.separator
        return if (child.path.startsWith(prefix)) child else null
    }

    private fun sha256(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { fis ->
            val buf = ByteArray(16384)
            while (true) {
                val n = fis.read(buf)
                if (n <= 0) break
                md.update(buf, 0, n)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }
}

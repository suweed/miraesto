package expo.modules.miraestoshare

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

data class NativeListEntry(
  val id: String,
  val title: String,
  val isDefault: Boolean,
  val itemCount: Int
)

object ShareStorage {
  private const val LISTS_FILE = "miraesto_lists.json"
  private const val INBOX_FILE = "miraesto_shared_inbox.json"
  private const val APP_STATE_FILE = "miraesto_app_state.json"
  private val lock = Any()

  private fun defaultListsArray(): JSONArray {
    val arr = JSONArray()
    arr.put(
      JSONObject()
        .put("id", "list-default")
        .put("title", "Mi lista")
        .put("is_default", true)
        .put("item_count", 0)
    )
    return arr
  }

  private fun readRawListsArrayLocked(context: Context): JSONArray {
    val file = File(context.filesDir, LISTS_FILE)
    if (!file.exists()) {
      return defaultListsArray()
    }
    return try {
      val txt = file.readText(Charsets.UTF_8).trim()
      if (txt.isEmpty()) defaultListsArray() else JSONArray(txt)
    } catch (_: Throwable) {
      defaultListsArray()
    }
  }

  fun readLists(context: Context): List<NativeListEntry> {
    synchronized(lock) {
      val arr = readRawListsArrayLocked(context)
      val out = mutableListOf<NativeListEntry>()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val id = obj.optString("id", "").trim()
        val title = obj.optString("title", "").trim()
        if (id.isEmpty() || title.isEmpty()) continue
        out.add(
          NativeListEntry(
            id = id,
            title = title,
            isDefault = obj.optBoolean("is_default", id == "list-default"),
            itemCount = obj.optInt("item_count", 0)
          )
        )
      }
      if (out.isEmpty()) {
        out.add(NativeListEntry("list-default", "Mi lista", true, 0))
      }
      return out
    }
  }

  fun writeListsCatalogJson(context: Context, json: String): Boolean {
    synchronized(lock) {
      return try {
        // Validar que sea un JSONArray válido antes de persistir
        JSONArray(json)
        File(context.filesDir, LISTS_FILE).writeText(json, Charsets.UTF_8)
        true
      } catch (_: Throwable) {
        false
      }
    }
  }

  fun enqueueSharedLink(
    context: Context,
    rawText: String,
    extractedUrl: String,
    titleHint: String?,
    listId: String
  ): Boolean {
    synchronized(lock) {
      return try {
        val inboxFile = File(context.filesDir, INBOX_FILE)
        val inboxArr = if (inboxFile.exists()) {
          try {
            val existing = inboxFile.readText(Charsets.UTF_8).trim()
            if (existing.isEmpty()) JSONArray() else JSONArray(existing)
          } catch (_: Throwable) {
            JSONArray()
          }
        } else {
          JSONArray()
        }

        val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
          timeZone = TimeZone.getTimeZone("UTC")
        }
        val nowMs = System.currentTimeMillis()
        val entry = JSONObject()
          .put("id", "shr-${nowMs}")
          .put("raw_text", rawText)
          .put("url", extractedUrl)
          .put("title_hint", titleHint ?: JSONObject.NULL)
          .put("list_id", listId)
          .put("created_at", isoFmt.format(Date(nowMs)))

        inboxArr.put(entry)
        inboxFile.writeText(inboxArr.toString(), Charsets.UTF_8)

        // Incrementar el contador visible en el catálogo local de listas
        val listsArr = readRawListsArrayLocked(context)
        for (i in 0 until listsArr.length()) {
          val obj = listsArr.optJSONObject(i) ?: continue
          if (obj.optString("id") == listId) {
            obj.put("item_count", obj.optInt("item_count", 0) + 1)
          }
        }
        File(context.filesDir, LISTS_FILE).writeText(listsArr.toString(), Charsets.UTF_8)
        true
      } catch (_: Throwable) {
        false
      }
    }
  }

  fun consumeInboxJson(context: Context): String {
    synchronized(lock) {
      val inboxFile = File(context.filesDir, INBOX_FILE)
      if (!inboxFile.exists()) return "[]"
      return try {
        val content = inboxFile.readText(Charsets.UTF_8).trim()
        inboxFile.writeText("[]", Charsets.UTF_8)
        if (content.isEmpty()) "[]" else content
      } catch (_: Throwable) {
        "[]"
      }
    }
  }

  fun readAppStateJson(context: Context): String? {
    synchronized(lock) {
      val stateFile = File(context.filesDir, APP_STATE_FILE)
      if (!stateFile.exists()) return null
      return try {
        val txt = stateFile.readText(Charsets.UTF_8).trim()
        txt.ifEmpty { null }
      } catch (_: Throwable) {
        null
      }
    }
  }

  fun writeAppStateJson(context: Context, json: String): Boolean {
    synchronized(lock) {
      return try {
        JSONObject(json)
        File(context.filesDir, APP_STATE_FILE).writeText(json, Charsets.UTF_8)
        true
      } catch (_: Throwable) {
        false
      }
    }
  }

  private const val SEEN_NOTIFS_FILE = "miraesto_seen_notifications.json"

  fun appendSeenNotificationId(context: Context, notifId: String) {
    if (notifId.isBlank()) return
    synchronized(lock) {
      try {
        val file = File(context.filesDir, SEEN_NOTIFS_FILE)
        val arr = if (file.exists()) {
          try {
            val txt = file.readText(Charsets.UTF_8).trim()
            if (txt.isEmpty()) JSONArray() else JSONArray(txt)
          } catch (_: Throwable) {
            JSONArray()
          }
        } else {
          JSONArray()
        }
        var exists = false
        for (i in 0 until arr.length()) {
          if (arr.optString(i) == notifId) {
            exists = true
            break
          }
        }
        if (!exists) {
          arr.put(notifId)
          file.writeText(arr.toString(), Charsets.UTF_8)
        }
      } catch (_: Throwable) {
      }
    }
  }

  fun consumeSeenNotificationIdsJson(context: Context): String {
    synchronized(lock) {
      val file = File(context.filesDir, SEEN_NOTIFS_FILE)
      if (!file.exists()) return "[]"
      return try {
        val content = file.readText(Charsets.UTF_8).trim()
        file.writeText("[]", Charsets.UTF_8)
        if (content.isEmpty()) "[]" else content
      } catch (_: Throwable) {
        "[]"
      }
    }
  }

  private const val OVERLAY_BUBBLES_FILE = "miraesto_overlay_bubbles.json"
  private const val AUTH_CONFIG_FILE = "miraesto_auth_config.json"

  fun readPendingOverlayBubblesJson(context: Context): String {
    synchronized(lock) {
      val file = File(context.filesDir, OVERLAY_BUBBLES_FILE)
      if (!file.exists()) return "[]"
      return try {
        val txt = file.readText(Charsets.UTF_8).trim()
        if (txt.isEmpty()) "[]" else txt
      } catch (_: Throwable) {
        "[]"
      }
    }
  }

  fun writePendingOverlayBubblesJson(context: Context, json: String): Boolean {
    synchronized(lock) {
      return try {
        JSONArray(json)
        File(context.filesDir, OVERLAY_BUBBLES_FILE).writeText(json, Charsets.UTF_8)
        true
      } catch (_: Throwable) {
        false
      }
    }
  }

  fun saveAuthConfig(context: Context, apiBaseUrl: String, authToken: String) {
    synchronized(lock) {
      try {
        val obj = JSONObject()
          .put("apiBaseUrl", apiBaseUrl)
          .put("authToken", authToken)
        File(context.filesDir, AUTH_CONFIG_FILE).writeText(obj.toString(), Charsets.UTF_8)
      } catch (_: Throwable) {
      }
    }
  }

  fun readAuthConfig(context: Context): Pair<String, String> {
    synchronized(lock) {
      val file = File(context.filesDir, AUTH_CONFIG_FILE)
      if (!file.exists()) return Pair("", "")
      return try {
        val obj = JSONObject(file.readText(Charsets.UTF_8))
        Pair(obj.optString("apiBaseUrl", ""), obj.optString("authToken", ""))
      } catch (_: Throwable) {
        Pair("", "")
      }
    }
  }
}

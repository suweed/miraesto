package expo.modules.miraestoshare

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

/**
 * Escucha los push notifications de FCM/Expo incluso cuando la app está cerrada
 * o en segundo plano. Si el payload es `new_shared_item`, actualiza la cola nativa
 * y muestra inmediatamente la burbuja flotante sobre otras apps.
 */
class PushBubbleReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pendingResult = goAsync()
    val appCtx = context.applicationContext
    Thread {
      try {
        handlePush(appCtx, intent)
      } catch (_: Exception) {
      } finally {
        pendingResult.finish()
      }
    }.start()
  }

  private fun handlePush(context: Context, intent: Intent) {
    val extras = intent.extras ?: return
    val rawBody = extras.getString("body") ?: return
    val data = try {
      JSONObject(rawBody)
    } catch (_: Exception) {
      return
    }

    if (data.optString("type") != "new_shared_item") return
    if (!BubbleOverlayManager.hasOverlayPermission(context)) return

    val listId = data.optString("list_id", "")
    val notifId = data.optString("notification_id", "")
    if (listId.isBlank() || notifId.isBlank()) return

    val listTitle = data.optString("list_title", "Lista compartida")
    val url = data.optString("url", "")
    val title = data.optString("title", "Nuevo video compartido")
    val platform = data.optString("platform", "other")
    val thumbUrl = data.optString("thumbnail_url", "")
    val actorUsername = data.optString("actor_username", "amigo")

    // Agregar al grupo de burbujas persistido en disco
    val groups = try {
      JSONArray(ShareStorage.readPendingOverlayBubblesJson(context))
    } catch (_: Exception) {
      JSONArray()
    }

    var targetGroup: JSONObject? = null
    for (i in 0 until groups.length()) {
      val g = groups.optJSONObject(i) ?: continue
      if (g.optString("listId") == listId) {
        targetGroup = g
        break
      }
    }

    val itemObj = JSONObject()
      .put("id", notifId)
      .put("itemId", data.optString("item_id", ""))
      .put("url", url)
      .put("title", title)
      .put("platform", platform)
      .put("thumbnailUrl", thumbUrl)
      .put("actorUsername", actorUsername)

    if (targetGroup == null) {
      val items = JSONArray().put(itemObj)
      targetGroup = JSONObject()
        .put("listId", listId)
        .put("listTitle", listTitle)
        .put("count", 1)
        .put("platform", platform)
        .put("thumbnailUrl", thumbUrl)
        .put("items", items)
      groups.put(targetGroup)
    } else {
      val items = targetGroup.optJSONArray("items") ?: JSONArray()
      var exists = false
      for (i in 0 until items.length()) {
        if (items.optJSONObject(i)?.optString("id") == notifId) {
          exists = true
          break
        }
      }
      if (!exists) {
        val updatedItems = JSONArray().put(itemObj)
        for (i in 0 until items.length()) {
          updatedItems.put(items.getJSONObject(i))
        }
        targetGroup.put("items", updatedItems)
        targetGroup.put("count", updatedItems.length())
        targetGroup.put("platform", platform)
        if (thumbUrl.isNotBlank()) {
          targetGroup.put("thumbnailUrl", thumbUrl)
        }
      }
    }

    val jsonOut = groups.toString()
    ShareStorage.writePendingOverlayBubblesJson(context, jsonOut)
    BubbleOverlayManager.showBubblesFromJson(context, jsonOut)
  }
}

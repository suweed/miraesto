package expo.modules.miraestoshare

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MiraEstoShareModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("MiraEstoShare")

    AsyncFunction("readAppStateJson") {
      ShareStorage.readAppStateJson(context)
    }

    AsyncFunction("writeAppStateJson") { json: String ->
      ShareStorage.writeAppStateJson(context, json)
    }

    AsyncFunction("syncListsCatalogJson") { json: String ->
      ShareStorage.writeListsCatalogJson(context, json)
    }

    AsyncFunction("consumeSharedInboxJson") {
      ShareStorage.consumeInboxJson(context)
    }

    AsyncFunction("hasOverlayPermission") {
      BubbleOverlayManager.hasOverlayPermission(context)
    }

    AsyncFunction("requestOverlayPermission") {
      BubbleOverlayManager.requestOverlayPermission(context)
      true
    }

    AsyncFunction("hasNotificationPermission") {
      NotificationHelper.hasPermission(context)
    }

    AsyncFunction("requestNotificationPermission") {
      NotificationHelper.requestPermission(context, appContext.currentActivity)
      true
    }

    AsyncFunction("showNativeNotification") { title: String, body: String, type: String, listId: String? ->
      NotificationHelper.showNotification(context, title, body, type, listId)
    }

    AsyncFunction("showOverlayBubblesJson") { groupsJson: String ->
      BubbleOverlayManager.showBubblesFromJson(context, groupsJson)
    }

    AsyncFunction("hideOverlayBubbles") {
      BubbleOverlayManager.hideAll(context)
      true
    }

    AsyncFunction("setApiAuthConfig") { apiBaseUrl: String, authToken: String ->
      BubbleOverlayManager.setApiAuthConfig(context, apiBaseUrl, authToken)
      true
    }

    AsyncFunction("consumeSeenNotificationIdsJson") {
      ShareStorage.consumeSeenNotificationIdsJson(context)
    }
  }
}

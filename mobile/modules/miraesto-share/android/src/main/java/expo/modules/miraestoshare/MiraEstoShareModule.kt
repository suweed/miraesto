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
  }
}

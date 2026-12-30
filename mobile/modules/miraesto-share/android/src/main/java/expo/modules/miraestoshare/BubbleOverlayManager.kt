package expo.modules.miraestoshare

import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.abs
import kotlin.math.hypot

object BubbleOverlayManager {
  private val mainHandler = Handler(Looper.getMainLooper())
  private val activeBubbles = LinkedHashMap<String, View>()
  private val bubbleBadgeViews = HashMap<String, TextView>()
  private val bubbleTotalCounts = HashMap<String, Int>()
  private val bubbleSeenCounts = HashMap<String, MutableSet<String>>()
  private val bubbleParamsMap = HashMap<String, WindowManager.LayoutParams>()
  private val bubbleSavedPos = HashMap<String, Pair<Int, Int>>()
  private var apiBaseUrl: String = ""
  private var authToken: String = ""
  private var trashTargetView: View? = null

  fun setApiAuthConfig(context: Context, baseUrl: String, token: String) {
    apiBaseUrl = baseUrl.trim().trimEnd('/')
    authToken = token.trim()
    ShareStorage.saveAuthConfig(context, apiBaseUrl, authToken)
  }

  private fun notifyBackendMarkRead(context: Context, notifId: String) {
    var base = apiBaseUrl
    var token = authToken
    if (base.isBlank() || token.isBlank()) {
      val (savedBase, savedToken) = ShareStorage.readAuthConfig(context)
      if (base.isBlank()) base = savedBase
      if (token.isBlank()) token = savedToken
    }
    if (base.isBlank() || token.isBlank() || notifId.isBlank()) return
    Thread {
      try {
        val conn = URL("$base/notifications/$notifId/read").openConnection() as HttpURLConnection
        conn.requestMethod = "PATCH"
        conn.setRequestProperty("Authorization", "Bearer $token")
        conn.setRequestProperty("Content-Type", "application/json")
        conn.connectTimeout = 5000
        conn.readTimeout = 5000
        conn.responseCode
        conn.disconnect()
      } catch (_: Exception) {
      }
    }.start()
  }

  fun sendItemReaction(context: Context, itemId: String, type: String = "sparkle_eye") {
    var base = apiBaseUrl
    var token = authToken
    if (base.isBlank() || token.isBlank()) {
      val (savedBase, savedToken) = ShareStorage.readAuthConfig(context)
      if (base.isBlank()) base = savedBase
      if (token.isBlank()) token = savedToken
    }
    if (base.isBlank() || token.isBlank() || itemId.isBlank()) return
    Thread {
      try {
        val conn = URL("$base/items/$itemId/reaction").openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.setRequestProperty("Authorization", "Bearer $token")
        conn.setRequestProperty("Content-Type", "application/json")
        conn.doOutput = true
        conn.connectTimeout = 5000
        conn.readTimeout = 5000
        val payload = JSONObject().put("type", type).toString().toByteArray(Charsets.UTF_8)
        conn.outputStream.use { it.write(payload) }
        conn.responseCode
        conn.disconnect()
      } catch (_: Exception) {
      }
    }.start()
  }

  fun moveBubbleToTopRightCorner(context: Context, listId: String) {
    val appCtx = context.applicationContext
    mainHandler.post {
      val view = activeBubbles[listId] ?: return@post
      val params = bubbleParamsMap[listId] ?: return@post
      if (!bubbleSavedPos.containsKey(listId)) {
        bubbleSavedPos[listId] = Pair(params.x, params.y)
      }
      val density = appCtx.resources.displayMetrics.density
      val bubblePx = (58 * density).toInt()
      val screenWidth = appCtx.resources.displayMetrics.widthPixels
      val screenHeight = appCtx.resources.displayMetrics.heightPixels
      params.x = (screenWidth - bubblePx - (18 * density).toInt()).coerceAtLeast(8)
      params.y = (screenHeight / 2 - (265 * density).toInt())
        .coerceIn((64 * density).toInt(), (screenHeight / 2).coerceAtLeast((80 * density).toInt()))
      val wm = appCtx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
      try {
        wm.updateViewLayout(view, params)
      } catch (_: Exception) {
      }
    }
  }

  fun restoreBubbleAfterPopup(context: Context, listId: String) {
    val appCtx = context.applicationContext
    mainHandler.post {
      val seenCount = bubbleSeenCounts[listId]?.size ?: 0
      val total = bubbleTotalCounts[listId] ?: 1
      val wm = appCtx.getSystemService(Context.WINDOW_SERVICE) as WindowManager

      if (seenCount >= total) {
        activeBubbles.remove(listId)?.let { view ->
          try {
            wm.removeView(view)
          } catch (_: Exception) {
          }
        }
        bubbleBadgeViews.remove(listId)
        bubbleParamsMap.remove(listId)
        bubbleSavedPos.remove(listId)
        return@post
      }

      val view = activeBubbles[listId] ?: return@post
      val params = bubbleParamsMap[listId] ?: return@post
      bubbleSavedPos.remove(listId)?.let { (ox, oy) ->
        params.x = ox
        params.y = oy
        try {
          wm.updateViewLayout(view, params)
        } catch (_: Exception) {
        }
      }
    }
  }

  fun markBubbleItemSeen(context: Context, listId: String, itemId: String) {
    ShareStorage.appendSeenNotificationId(context, itemId)
    notifyBackendMarkRead(context, itemId)

    val seenSet = bubbleSeenCounts.getOrPut(listId) { mutableSetOf() }
    seenSet.add(itemId)
    val total = bubbleTotalCounts[listId] ?: 1
    val remaining = (total - seenSet.size).coerceAtLeast(0)

    mainHandler.post {
      if (remaining == 0) {
        bubbleBadgeViews[listId]?.visibility = View.GONE
      } else {
        bubbleBadgeViews[listId]?.text = if (remaining > 9) "9+" else remaining.toString()
      }
    }
  }

  fun hasOverlayPermission(context: Context): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      Settings.canDrawOverlays(context)
    } else {
      true
    }
  }

  fun requestOverlayPermission(context: Context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:${context.packageName}")
      ).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }
  }

  fun hideAll(context: Context) {
    ShareStorage.writePendingOverlayBubblesJson(context, "[]")
    mainHandler.post {
      val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
      removeTrashTarget(wm)
      activeBubbles.values.forEach { view ->
        try {
          wm.removeView(view)
        } catch (_: Exception) {
        }
      }
      activeBubbles.clear()
      bubbleBadgeViews.clear()
      bubbleParamsMap.clear()
      bubbleSavedPos.clear()
      bubbleSeenCounts.clear()
      bubbleTotalCounts.clear()
    }
  }

  private fun removeTrashTarget(wm: WindowManager) {
    trashTargetView?.let { tv ->
      try {
        wm.removeView(tv)
      } catch (_: Exception) {
      }
    }
    trashTargetView = null
  }

  private fun showTrashTarget(
    appCtx: Context,
    wm: WindowManager,
    layoutType: Int,
    density: Float,
    screenWidth: Int,
    screenHeight: Int,
    highlighted: Boolean
  ): View {
    val sizePx = (66 * density).toInt()
    val existing = trashTargetView as? TextView
    if (existing != null) {
      existing.background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor(if (highlighted) "#DC2626" else "#CC1F2937"))
        setStroke((2.5f * density).toInt(), Color.WHITE)
      }
      val scale = if (highlighted) 1.15f else 1f
      existing.scaleX = scale
      existing.scaleY = scale
      return existing
    }

    val target = TextView(appCtx).apply {
      text = "🗑"
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
      gravity = Gravity.CENTER
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#CC1F2937"))
        setStroke((2.5f * density).toInt(), Color.WHITE)
      }
      elevation = 14 * density
    }

    val params = WindowManager.LayoutParams(
      sizePx,
      sizePx,
      layoutType,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      x = (screenWidth - sizePx) / 2
      y = screenHeight - sizePx - (64 * density).toInt()
    }

    try {
      wm.addView(target, params)
      trashTargetView = target
    } catch (_: Exception) {
    }
    return target
  }

  fun showBubblesFromJson(context: Context, groupsJson: String): Boolean {
    if (!hasOverlayPermission(context)) return false
    val appCtx = context.applicationContext

    mainHandler.post {
      val wm = appCtx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
      removeTrashTarget(wm)

      activeBubbles.values.forEach { view ->
        try {
          wm.removeView(view)
        } catch (_: Exception) {
        }
      }
      activeBubbles.clear()

      val groups = try {
        JSONArray(groupsJson)
      } catch (_: Exception) {
        return@post
      }

      val density = appCtx.resources.displayMetrics.density
      val bubblePx = (58 * density).toInt()
      val gapYPx = (82 * density).toInt()
      val gapXPx = (74 * density).toInt()
      val screenWidth = appCtx.resources.displayMetrics.widthPixels
      val screenHeight = appCtx.resources.displayMetrics.heightPixels
      val trashCenterX = screenWidth / 2f
      val trashCenterY = screenHeight - (97 * density)
      val trashHitRadius = 78 * density

      val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
      } else {
        @Suppress("DEPRECATION")
        WindowManager.LayoutParams.TYPE_PHONE
      }

      for (i in 0 until groups.length()) {
        val group = groups.optJSONObject(i) ?: continue
        val listId = group.optString("listId", "list-$i")
        val listTitle = group.optString("listTitle", "Lista compartida")
        val count = group.optInt("count", 1)
        val platform = group.optString("platform", "other").lowercase()
        val thumbUrl = group.optString("thumbnailUrl", "")
        val itemsJson = group.optJSONArray("items")?.toString() ?: "[]"

        val col = i / 4
        val row = i % 4
        val startX = (screenWidth - bubblePx - (14 * density).toInt() - col * gapXPx)
          .coerceAtLeast((8 * density).toInt())
        val startY = (screenHeight / 2 - (70 * density).toInt() + row * gapYPx)
          .coerceIn(
            (80 * density).toInt(),
            (screenHeight - bubblePx - (120 * density).toInt()).coerceAtLeast((90 * density).toInt())
          )

        val params = WindowManager.LayoutParams(
          bubblePx + (8 * density).toInt(),
          bubblePx + (8 * density).toInt(),
          layoutType,
          WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
          PixelFormat.TRANSLUCENT
        ).apply {
          gravity = Gravity.TOP or Gravity.START
          x = startX
          y = startY
        }

        val root = FrameLayout(appCtx)

        val circle = FrameLayout(appCtx).apply {
          layoutParams = FrameLayout.LayoutParams(bubblePx, bubblePx, Gravity.BOTTOM or Gravity.START)
          background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(platformColor(platform))
            setStroke((2.5f * density).toInt(), Color.WHITE)
          }
          elevation = 8 * density
          clipToOutline = true
        }

        val labelView = TextView(appCtx).apply {
          text = platformLabel(platform)
          setTextColor(Color.WHITE)
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
          setTypeface(typeface, Typeface.BOLD)
          gravity = Gravity.CENTER
          layoutParams = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
          )
        }
        circle.addView(labelView)

        if (thumbUrl.isNotBlank()) {
          val imgView = ImageView(appCtx).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            layoutParams = FrameLayout.LayoutParams(
              FrameLayout.LayoutParams.MATCH_PARENT,
              FrameLayout.LayoutParams.MATCH_PARENT
            )
            visibility = View.GONE
          }
          circle.addView(imgView)
          loadThumbnailAsync(thumbUrl, imgView, labelView)
        }

        root.addView(circle)

        val badgeSize = (22 * density).toInt()
        val badge = TextView(appCtx).apply {
          text = if (count > 9) "9+" else count.toString()
          setTextColor(Color.WHITE)
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 10.5f)
          setTypeface(typeface, Typeface.BOLD)
          gravity = Gravity.CENTER
          background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#EF4444"))
            setStroke((1.8f * density).toInt(), Color.WHITE)
          }
          layoutParams = FrameLayout.LayoutParams(badgeSize, badgeSize, Gravity.TOP or Gravity.END)
          elevation = 10 * density
        }
        root.addView(badge)
        bubbleBadgeViews[listId] = badge
        bubbleTotalCounts[listId] = count
        bubbleSeenCounts.remove(listId)

        var initX = 0
        var initY = 0
        var touchX = 0f
        var touchY = 0f
        var moved = false
        var overTrash = false

        root.setOnTouchListener { _, event ->
          when (event.action) {
            MotionEvent.ACTION_DOWN -> {
              initX = params.x
              initY = params.y
              touchX = event.rawX
              touchY = event.rawY
              moved = false
              overTrash = false
              true
            }
            MotionEvent.ACTION_MOVE -> {
              val dx = (event.rawX - touchX).toInt()
              val dy = (event.rawY - touchY).toInt()
              if (abs(dx) > 8 || abs(dy) > 8) {
                moved = true
                params.x = (initX + dx).coerceIn(0, screenWidth - bubblePx)
                params.y = (initY + dy).coerceIn(0, screenHeight - bubblePx)
                try {
                  wm.updateViewLayout(root, params)
                } catch (_: Exception) {
                }

                val centerX = params.x + bubblePx / 2f
                val centerY = params.y + bubblePx / 2f
                overTrash = hypot(centerX - trashCenterX, centerY - trashCenterY) <= trashHitRadius
                showTrashTarget(appCtx, wm, layoutType, density, screenWidth, screenHeight, overTrash)
              }
              true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
              removeTrashTarget(wm)
              if (moved && overTrash) {
                // Solo oculta la burbuja de la pantalla; las notificaciones siguen pendientes dentro de la app
                try {
                  wm.removeView(root)
                } catch (_: Exception) {
                }
                activeBubbles.remove(listId)
                bubbleBadgeViews.remove(listId)
                bubbleParamsMap.remove(listId)
                bubbleSavedPos.remove(listId)
                bubbleSeenCounts.remove(listId)
                bubbleTotalCounts.remove(listId)
              } else if (!moved) {
                if (!BubblePopupActivity.closeIfOpenFor(listId)) {
                  val popupIntent = Intent(appCtx, BubblePopupActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    putExtra("list_id", listId)
                    putExtra("list_title", listTitle)
                    putExtra("items_json", itemsJson)
                  }
                  appCtx.startActivity(popupIntent)
                }
              }
              true
            }
            else -> false
          }
        }

        try {
          wm.addView(root, params)
          activeBubbles[listId] = root
          bubbleParamsMap[listId] = params
        } catch (_: Exception) {
        }
      }
    }
    return true
  }

  private fun loadThumbnailAsync(urlStr: String, imgView: ImageView, fallbackLabel: TextView) {
    Thread {
      try {
        val conn = URL(urlStr).openConnection() as HttpURLConnection
        conn.connectTimeout = 4000
        conn.readTimeout = 4000
        conn.doInput = true
        conn.connect()
        val stream = conn.inputStream
        val bmp = BitmapFactory.decodeStream(stream)
        stream.close()
        conn.disconnect()
        if (bmp != null) {
          mainHandler.post {
            imgView.setImageBitmap(bmp)
            imgView.visibility = View.VISIBLE
            fallbackLabel.visibility = View.GONE
          }
        }
      } catch (_: Exception) {
      }
    }.start()
  }

  private fun platformColor(platform: String): Int = when (platform) {
    "youtube" -> Color.parseColor("#FF0000")
    "facebook" -> Color.parseColor("#1877F2")
    "instagram" -> Color.parseColor("#E1306C")
    "tiktok" -> Color.parseColor("#111827")
    "x", "twitter" -> Color.parseColor("#0F172A")
    "reddit" -> Color.parseColor("#FF4500")
    "vimeo" -> Color.parseColor("#1AB7EA")
    "dailymotion" -> Color.parseColor("#0066DC")
    else -> Color.parseColor("#2563EB")
  }

  private fun platformLabel(platform: String): String = when (platform) {
    "youtube" -> "YT"
    "facebook" -> "f"
    "instagram" -> "IG"
    "tiktok" -> "TT"
    "x", "twitter" -> "X"
    "reddit" -> "r/"
    "vimeo" -> "V"
    "dailymotion" -> "dm"
    else -> "↗"
  }
}

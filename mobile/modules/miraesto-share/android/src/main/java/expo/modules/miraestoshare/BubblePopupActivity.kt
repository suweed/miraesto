package expo.modules.miraestoshare

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject

class BubblePopupActivity : Activity() {
  companion object {
    @Volatile
    var currentInstance: BubblePopupActivity? = null
    @Volatile
    var currentListId: String? = null

    fun closeIfOpenFor(listId: String): Boolean {
      val inst = currentInstance
      if (inst != null && currentListId == listId) {
        inst.runOnUiThread { inst.finish() }
        return true
      }
      return false
    }
  }

  private var listId: String = ""
  private var itemsArray: JSONArray = JSONArray()
  private var currentIndex: Int = 0
  private var webView: WebView? = null
  private val seenIds = mutableSetOf<String>()

  private lateinit var titleView: TextView
  private lateinit var subtitleView: TextView
  private lateinit var pagerRow: LinearLayout
  private lateinit var prevBtn: Button
  private lateinit var nextBtn: Button
  private lateinit var pagerCountView: TextView

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    currentInstance = this

    val density = resources.displayMetrics.density
    listId = intent.getStringExtra("list_id") ?: ""
    currentListId = listId
    try {
      NotificationManagerCompat.from(this).cancelAll()
    } catch (_: Exception) {
    }
    if (listId.isNotBlank()) {
      BubbleOverlayManager.moveBubbleToTopRightCorner(this, listId)
    }
    val listTitle = intent.getStringExtra("list_title") ?: "Lista compartida"
    val rawItemsJson = intent.getStringExtra("items_json") ?: "[]"

    itemsArray = try {
      JSONArray(rawItemsJson)
    } catch (_: Exception) {
      JSONArray()
    }

    val root = FrameLayout(this).apply {
      setBackgroundColor(Color.parseColor("#990F172A"))
      setOnClickListener { finish() }
    }

    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      val pad = (14 * density).toInt()
      setPadding(pad, pad, pad, pad)
      background = GradientDrawable().apply {
        setColor(Color.WHITE)
        cornerRadius = 22 * density
      }
      isClickable = true
      elevation = 14 * density
      layoutParams = FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        FrameLayout.LayoutParams.WRAP_CONTENT,
        Gravity.CENTER
      ).apply {
        setMargins((14 * density).toInt(), (36 * density).toInt(), (14 * density).toInt(), (36 * density).toInt())
      }
    }

    // Header
    val headerRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    val headerInfo = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
    }
    val listHeading = TextView(this).apply {
      text = listTitle
      setTextColor(Color.parseColor("#111827"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      setTypeface(typeface, Typeface.BOLD)
    }
    subtitleView = TextView(this).apply {
      setTextColor(Color.parseColor("#6B7280"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
    }
    headerInfo.addView(listHeading)
    headerInfo.addView(subtitleView)
    headerRow.addView(headerInfo)

    val closeCircle = Button(this).apply {
      text = "✕"
      isAllCaps = false
      setTextColor(Color.parseColor("#374151"))
      val btnSize = (36 * density).toInt()
      layoutParams = LinearLayout.LayoutParams(btnSize, btnSize)
      setPadding(0, 0, 0, 0)
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#F3F4F6"))
      }
      setOnClickListener { finish() }
    }
    headerRow.addView(closeCircle)
    card.addView(headerRow)

    // Paginación solo con iconos (visible solo si hay > 1 video)
    val navSize = (36 * density).toInt()
    pagerRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      setPadding(0, (8 * density).toInt(), 0, (4 * density).toInt())
    }
    prevBtn = Button(this).apply {
      text = "‹"
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
      setTextColor(Color.parseColor("#1D4ED8"))
      setPadding(0, 0, 0, (2 * density).toInt())
      layoutParams = LinearLayout.LayoutParams(navSize, navSize)
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#EFF6FF"))
      }
      setOnClickListener {
        if (currentIndex > 0) {
          currentIndex -= 1
          renderCurrentItem()
        }
      }
    }
    pagerCountView = TextView(this).apply {
      setTextColor(Color.parseColor("#6B7280"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
      setTypeface(typeface, Typeface.BOLD)
      setPadding((14 * density).toInt(), 0, (14 * density).toInt(), 0)
    }
    nextBtn = Button(this).apply {
      text = "›"
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
      setTextColor(Color.parseColor("#1D4ED8"))
      setPadding(0, 0, 0, (2 * density).toInt())
      layoutParams = LinearLayout.LayoutParams(navSize, navSize)
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#EFF6FF"))
      }
      setOnClickListener {
        if (currentIndex < itemsArray.length() - 1) {
          currentIndex += 1
          renderCurrentItem()
        }
      }
    }
    pagerRow.addView(prevBtn)
    pagerRow.addView(pagerCountView)
    pagerRow.addView(nextBtn)
    card.addView(pagerRow)

    // Reproductor embebido a pantalla completa del contenedor (16:9)
    val playerContainer = FrameLayout(this).apply {
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        (220 * density).toInt()
      ).apply {
        topMargin = (10 * density).toInt()
        bottomMargin = (10 * density).toInt()
      }
      background = GradientDrawable().apply {
        setColor(Color.BLACK)
        cornerRadius = 14 * density
      }
      clipToOutline = true
    }

    webView = WebView(this).apply {
      layoutParams = FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        FrameLayout.LayoutParams.MATCH_PARENT
      )
      setBackgroundColor(Color.BLACK)
      settings.javaScriptEnabled = true
      settings.domStorageEnabled = true
      settings.allowFileAccess = false
      settings.allowContentAccess = false
      settings.mediaPlaybackRequiresUserGesture = false
      settings.loadWithOverviewMode = true
      settings.useWideViewPort = true
      settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
      webChromeClient = WebChromeClient()
      webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
          val reqUrl = request?.url?.toString() ?: return true
          return !isSafeWebUrl(reqUrl)
        }
      }
    }
    playerContainer.addView(webView)
    card.addView(playerContainer)

    // Footer: título + botones solo con icono (Ver en la app y Abrir enlace)
    val footerRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    titleView = TextView(this).apply {
      setTextColor(Color.parseColor("#111827"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      setTypeface(typeface, Typeface.BOLD)
      maxLines = 2
      layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
        marginEnd = (10 * density).toInt()
      }
    }
    footerRow.addView(titleView)

    val actionSize = (38 * density).toInt()
    val reactionIconBtn = Button(this).apply {
      text = "✨"
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      setPadding(0, 0, 0, 0)
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#F3F4F6"))
        setStroke((1 * density).toInt(), Color.parseColor("#E5E7EB"))
      }
      layoutParams = LinearLayout.LayoutParams(actionSize, actionSize).apply {
        marginEnd = (8 * density).toInt()
      }
      setOnClickListener {
        val current = currentItem()
        val videoItemId = current?.optString("itemId", "") ?: ""
        if (videoItemId.isNotBlank()) {
          BubbleOverlayManager.sendItemReaction(this@BubblePopupActivity, videoItemId, "sparkle_eye")
          background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#DBEAFE"))
            setStroke((1.5f * density).toInt(), Color.parseColor("#2563EB"))
          }
        }
      }
    }

    val openAppIconBtn = Button(this).apply {
      text = "▤"
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      setTextColor(Color.WHITE)
      setPadding(0, 0, 0, 0)
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#111827"))
      }
      layoutParams = LinearLayout.LayoutParams(actionSize, actionSize).apply {
        marginEnd = (8 * density).toInt()
      }
      setOnClickListener {
        val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        if (launch != null) {
          startActivity(launch)
        }
        finish()
      }
    }

    val openLinkIconBtn = Button(this).apply {
      text = "↗"
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      setTextColor(Color.parseColor("#1F2937"))
      setPadding(0, 0, 0, 0)
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.parseColor("#F3F4F6"))
        setStroke((1 * density).toInt(), Color.parseColor("#E5E7EB"))
      }
      layoutParams = LinearLayout.LayoutParams(actionSize, actionSize)
      setOnClickListener {
        val current = currentItem()
        val targetUrl = current?.optString("url", "") ?: ""
        if (isSafeWebUrl(targetUrl)) {
          try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(targetUrl)))
          } catch (_: Exception) {
          }
        }
        finish()
      }
    }

    footerRow.addView(reactionIconBtn)
    footerRow.addView(openAppIconBtn)
    footerRow.addView(openLinkIconBtn)
    card.addView(footerRow)

    root.addView(card)
    setContentView(root)

    renderCurrentItem()
  }

  private fun currentItem(): JSONObject? {
    if (itemsArray.length() == 0) return null
    return itemsArray.optJSONObject(currentIndex.coerceIn(0, itemsArray.length() - 1))
  }

  private fun renderCurrentItem() {
    val total = itemsArray.length()
    pagerRow.visibility = if (total > 1) View.VISIBLE else View.GONE
    pagerCountView.text = "${currentIndex + 1} / $total"
    prevBtn.isEnabled = currentIndex > 0
    prevBtn.alpha = if (currentIndex > 0) 1f else 0.35f
    nextBtn.isEnabled = currentIndex < total - 1
    nextBtn.alpha = if (currentIndex < total - 1) 1f else 0.35f

    val item = currentItem() ?: return
    val itemId = item.optString("id", "")
    if (itemId.isNotBlank()) {
      seenIds.add(itemId)
      BubbleOverlayManager.markBubbleItemSeen(this, listId, itemId)
    }

    val actor = item.optString("actorUsername", "amigo")
    val title = item.optString("title", "Nuevo video compartido")
    val url = item.optString("url", "")
    val platform = item.optString("platform", "other").lowercase()

    subtitleView.text = "@$actor agregó un nuevo video"
    titleView.text = title

    val embedHtml = buildEmbedUrlOrHtml(url, platform)
    if (embedHtml.isNotBlank()) {
      if (embedHtml.startsWith("http")) {
        if (isSafeWebUrl(embedHtml)) {
          webView?.loadUrl(embedHtml)
        }
      } else {
        webView?.loadDataWithBaseURL("https://www.youtube-nocookie.com", embedHtml, "text/html", "utf-8", null)
      }
    }
  }

  private fun isSafeWebUrl(rawUrl: String): Boolean {
    if (rawUrl.isBlank()) return false
    return try {
      val parsed = Uri.parse(rawUrl.trim())
      val scheme = parsed.scheme?.lowercase() ?: return false
      val host = parsed.host
      (scheme == "https" || scheme == "http") && !host.isNullOrBlank()
    } catch (_: Exception) {
      false
    }
  }

  private fun buildEmbedUrlOrHtml(url: String, platform: String): String {
    if (url.isBlank()) return ""
    if (platform == "youtube" || url.contains("youtu.be") || url.contains("youtube.com")) {
      val idRegex = Regex("(?:v=|youtu\\.be/|embed/|shorts/)([a-zA-Z0-9_-]{11})")
      val match = idRegex.find(url)
      val videoId = match?.groupValues?.getOrNull(1)
      if (!videoId.isNullOrBlank()) {
        return """
          <!DOCTYPE html>
          <html>
            <head>
              <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
              <style>
                html, body { margin:0; padding:0; width:100%; height:100%; background:#000; overflow:hidden; }
                iframe { position:fixed; top:0; left:0; width:100%; height:100%; border:0; display:block; }
              </style>
            </head>
            <body>
              <iframe
                src="https://www.youtube-nocookie.com/embed/$videoId?playsinline=1&rel=0"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowfullscreen>
              </iframe>
            </body>
          </html>
        """.trimIndent()
      }
    }
    return url
  }

  override fun onDestroy() {
    if (listId.isNotBlank()) {
      BubbleOverlayManager.restoreBubbleAfterPopup(this, listId)
    }
    if (currentInstance === this) {
      currentInstance = null
      currentListId = null
    }
    webView?.stopLoading()
    webView?.destroy()
    webView = null
    super.onDestroy()
  }
}

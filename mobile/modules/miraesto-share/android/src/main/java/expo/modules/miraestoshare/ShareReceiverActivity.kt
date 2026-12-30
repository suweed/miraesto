package expo.modules.miraestoshare

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

class ShareReceiverActivity : Activity() {
  private var selectedListId: String = "list-default"
  private var isSaving: Boolean = false
  private val rowViews = mutableListOf<ListOptionRowHolder>()

  private data class PlatformBadgeInfo(val label: String, val colorHex: String)

  private data class ListOptionRowHolder(
    val entry: NativeListEntry,
    val container: LinearLayout,
    val radioOuter: FrameLayout,
    val radioDot: View,
    val titleView: TextView
  )

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    window?.apply {
      addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
      statusBarColor = Color.TRANSPARENT
      navigationBarColor = Color.parseColor("#FFFFFF")
    }

    val rawSharedText = extractIncomingText(intent)
    val subjectHint = intent?.getStringExtra(Intent.EXTRA_SUBJECT)?.trim()?.takeIf { it.isNotEmpty() }
    val extractedUrl = extractFirstHttpUrl(rawSharedText)

    if (extractedUrl == null) {
      // Si el texto compartido no incluye ninguna URL válida, cerrar limpiamente
      closeSilently()
      return
    }

    val lists = ShareStorage.readLists(this)
    val defaultEntry = lists.firstOrNull { it.isDefault } ?: lists.first()
    selectedListId = defaultEntry.id

    val badge = detectPlatformBadge(extractedUrl)
    setContentView(buildPopupRootView(rawSharedText, extractedUrl, subjectHint, badge, lists))
  }

  override fun onNewIntent(intent: Intent?) {
    super.onNewIntent(intent)
    setIntent(intent)
  }

  @Suppress("DEPRECATION")
  override fun onBackPressed() {
    closeSilently()
  }

  @Suppress("DEPRECATION")
  private fun closeSilently() {
    finish()
    overridePendingTransition(0, 0)
  }

  private fun dp(value: Float): Int {
    return TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      value,
      resources.displayMetrics
    ).toInt()
  }

  private fun dpF(value: Float): Float {
    return TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      value,
      resources.displayMetrics
    )
  }

  private fun roundedShape(
    fillHex: String,
    radiusDp: Float,
    strokeHex: String? = null,
    strokeWidthDp: Float = 1f
  ): GradientDrawable {
    return GradientDrawable().apply {
      shape = GradientDrawable.RECTANGLE
      cornerRadius = dpF(radiusDp)
      setColor(Color.parseColor(fillHex))
      if (strokeHex != null) {
        setStroke(dp(strokeWidthDp).coerceAtLeast(1), Color.parseColor(strokeHex))
      }
    }
  }

  private fun extractIncomingText(srcIntent: Intent?): String {
    if (srcIntent == null) return ""
    if (srcIntent.action == Intent.ACTION_SEND) {
      val extraText = srcIntent.getStringExtra(Intent.EXTRA_TEXT)
      if (!extraText.isNullOrBlank()) return extraText.trim()
      val clip = srcIntent.clipData
      if (clip != null && clip.itemCount > 0) {
        val coerced = clip.getItemAt(0).coerceToText(this)?.toString()
        if (!coerced.isNullOrBlank()) return coerced.trim()
      }
    }
    return srcIntent.dataString?.trim() ?: ""
  }

  private fun extractFirstHttpUrl(raw: String): String? {
    val match = Regex("https?://[^\\s\"'<>\\)\\]]+", RegexOption.IGNORE_CASE).find(raw)
    return match?.value?.trim()
  }

  private fun detectPlatformBadge(urlStr: String): PlatformBadgeInfo {
    val host = try {
      (Uri.parse(urlStr).host ?: "")
        .lowercase()
        .removePrefix("www.")
        .removePrefix("m.")
        .removePrefix("mobile.")
        .removePrefix("web.")
    } catch (_: Throwable) {
      ""
    }

    return when {
      host == "youtube.com" || host == "youtu.be" || host.endsWith(".youtube.com") ->
        PlatformBadgeInfo("YouTube", "#DC2626")
      host.contains("facebook.com") || host == "fb.watch" || host == "fb.gg" ->
        PlatformBadgeInfo("Facebook", "#1877F2")
      host == "tiktok.com" || host.endsWith(".tiktok.com") ->
        PlatformBadgeInfo("TikTok", "#111827")
      host == "instagram.com" || host.endsWith(".instagram.com") || host == "instagr.am" ->
        PlatformBadgeInfo("Instagram", "#E1306C")
      host == "x.com" || host.contains("twitter.com") || host == "t.co" ->
        PlatformBadgeInfo("X", "#0F172A")
      host == "reddit.com" || host.endsWith(".reddit.com") || host == "redd.it" || host.endsWith(".redd.it") ->
        PlatformBadgeInfo("Reddit", "#FF4500")
      host.isNotEmpty() ->
        PlatformBadgeInfo(host, "#0D9488")
      else ->
        PlatformBadgeInfo("Web", "#0D9488")
    }
  }

  private fun buildPopupRootView(
    rawSharedText: String,
    extractedUrl: String,
    subjectHint: String?,
    badge: PlatformBadgeInfo,
    lists: List<NativeListEntry>
  ): View {
    // Contenedor pantalla completa transparente: tocar fuera de la tarjeta cierra sin abrir MiraEsto
    val rootOverlay = FrameLayout(this).apply {
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
      setBackgroundColor(Color.TRANSPARENT)
      setOnClickListener { closeSilently() }
    }

    val topRadius = dpF(24f)
    val sheetBg = GradientDrawable().apply {
      shape = GradientDrawable.RECTANGLE
      cornerRadii = floatArrayOf(topRadius, topRadius, topRadius, topRadius, 0f, 0f, 0f, 0f)
      setColor(Color.parseColor("#FFFFFF"))
    }

    val sheetCard = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      background = sheetBg
      isClickable = true
      isFocusable = true
      elevation = dpF(16f)
      setPadding(dp(18f), dp(10f), dp(18f), dp(46f))
      layoutParams = FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
        Gravity.BOTTOM
      )
    }

    // 1. Barra superior (handle)
    val handleBar = View(this).apply {
      background = roundedShape("#D1D5DB", 3f)
      layoutParams = LinearLayout.LayoutParams(dp(40f), dp(4.5f)).apply {
        gravity = Gravity.CENTER_HORIZONTAL
        bottomMargin = dp(12f)
      }
    }
    sheetCard.addView(handleBar)

    // Contenedor intercambiable (selector de listas -> banner de confirmación)
    val interactiveSection = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    }

    // 2. Encabezado: [M] Guardar en MiraEsto  ........  [✕] [Disquete]
    val headerRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(12f)
      }
    }

    val mBadge = TextView(this).apply {
      text = "M"
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      background = roundedShape("#111827", 8f)
      layoutParams = LinearLayout.LayoutParams(dp(26f), dp(26f)).apply {
        rightMargin = dp(8f)
      }
    }

    val headerTitle = TextView(this).apply {
      text = "Guardar en MiraEsto"
      setTextColor(Color.parseColor("#111827"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      typeface = Typeface.DEFAULT_BOLD
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
      layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
        rightMargin = dp(8f)
      }
    }

    val headerActionsGroup = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }

    val cancelBtn = FrameLayout(this).apply {
      contentDescription = "Cancelar"
      background = roundedShape("#F3F4F6", 20f, "#E5E7EB", 1f)
      layoutParams = LinearLayout.LayoutParams(dp(40f), dp(40f)).apply {
        rightMargin = dp(10f)
      }
      addView(
        CloseGlyphView(this@ShareReceiverActivity),
        FrameLayout.LayoutParams(dp(18f), dp(18f), Gravity.CENTER)
      )
      setOnClickListener { closeSilently() }
    }

    val saveBtn = FrameLayout(this).apply {
      contentDescription = "Guardar enlace"
      background = roundedShape("#111827", 20f)
      layoutParams = LinearLayout.LayoutParams(dp(40f), dp(40f))
      addView(
        DisketteGlyphView(this@ShareReceiverActivity),
        FrameLayout.LayoutParams(dp(18f), dp(18f), Gravity.CENTER)
      )
      setOnClickListener {
        if (isSaving) return@setOnClickListener
        isSaving = true
        headerActionsGroup.visibility = View.GONE

        val chosen = lists.firstOrNull { it.id == selectedListId } ?: lists.first()
        ShareStorage.enqueueSharedLink(
          context = this@ShareReceiverActivity,
          rawText = rawSharedText,
          extractedUrl = extractedUrl,
          titleHint = subjectHint,
          listId = chosen.id
        )

        interactiveSection.removeAllViews()
        val savedBanner = TextView(this@ShareReceiverActivity).apply {
          text = "✓ Guardado en ${chosen.title}"
          setTextColor(Color.parseColor("#065F46"))
          setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
          typeface = Typeface.DEFAULT_BOLD
          gravity = Gravity.CENTER
          background = roundedShape("#ECFDF5", 14f, "#A7F3D0", 1f)
          setPadding(dp(16f), dp(14f), dp(16f), dp(14f))
          layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
          ).apply {
            topMargin = dp(6f)
            bottomMargin = dp(6f)
          }
        }
        interactiveSection.addView(savedBanner)

        Handler(Looper.getMainLooper()).postDelayed({ closeSilently() }, 420L)
      }
    }

    headerActionsGroup.addView(cancelBtn)
    headerActionsGroup.addView(saveBtn)

    headerRow.addView(mBadge)
    headerRow.addView(headerTitle)
    headerRow.addView(headerActionsGroup)
    sheetCard.addView(headerRow)

    // 3. Vista previa compacta del link detectado
    val previewRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      background = roundedShape("#F8FAFC", 14f, "#E2E8F0", 1f)
      setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(14f)
      }
    }

    val platformPill = TextView(this).apply {
      text = badge.label
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
      typeface = Typeface.DEFAULT_BOLD
      background = roundedShape(badge.colorHex, 8f)
      setPadding(dp(9f), dp(4f), dp(9f), dp(4f))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        rightMargin = dp(10f)
      }
    }

    val urlPreviewText = TextView(this).apply {
      text = subjectHint?.takeIf { it.length >= 4 && !it.startsWith("http") } ?: extractedUrl
      setTextColor(Color.parseColor("#1E293B"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
      typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
      layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
    }

    previewRow.addView(platformPill)
    previewRow.addView(urlPreviewText)
    sheetCard.addView(previewRow)

    val sectionLabel = TextView(this).apply {
      text = "Selecciona una lista"
      setTextColor(Color.parseColor("#475569"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
      typeface = Typeface.DEFAULT_BOLD
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(8f)
      }
    }
    interactiveSection.addView(sectionLabel)

    // 4. Listado de listas seleccionables en 1 toque
    val listsColumn = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    }

    rowViews.clear()
    for (entry in lists) {
      val holder = createListOptionRow(entry)
      rowViews.add(holder)
      listsColumn.addView(holder.container)
    }
    refreshListSelectionStyles()

    val maxScrollHeight = (resources.displayMetrics.heightPixels * 0.34f).toInt()
    val scrollContainer = object : ScrollView(this) {
      override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val cappedSpec = MeasureSpec.makeMeasureSpec(maxScrollHeight, MeasureSpec.AT_MOST)
        super.onMeasure(widthMeasureSpec, cappedSpec)
      }
    }.apply {
      isVerticalScrollBarEnabled = false
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
      addView(listsColumn)
    }
    interactiveSection.addView(scrollContainer)

    sheetCard.addView(interactiveSection)
    rootOverlay.addView(sheetCard)
    return rootOverlay
  }

  private fun createListOptionRow(entry: NativeListEntry): ListOptionRowHolder {
    val row = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      setPadding(dp(13f), dp(12f), dp(13f), dp(12f))
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = dp(8f)
      }
    }

    val radioOuter = FrameLayout(this).apply {
      layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
        rightMargin = dp(9f)
      }
    }
    val radioDot = View(this).apply {
      background = roundedShape("#2563EB", 5f)
      layoutParams = FrameLayout.LayoutParams(dp(9f), dp(9f), Gravity.CENTER)
    }
    radioOuter.addView(radioDot)

    val leftGroup = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
        rightMargin = dp(8f)
      }
    }

    val titleView = TextView(this).apply {
      text = entry.title
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
      maxLines = 1
      ellipsize = TextUtils.TruncateAt.END
      layoutParams = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.WRAP_CONTENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    }

    leftGroup.addView(radioOuter)
    leftGroup.addView(titleView)

    if (entry.isDefault) {
      val defaultTag = TextView(this).apply {
        text = "Por defecto"
        setTextColor(Color.parseColor("#1D4ED8"))
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f)
        typeface = Typeface.DEFAULT_BOLD
        background = roundedShape("#DBEAFE", 99f)
        setPadding(dp(7f), dp(2f), dp(7f), dp(2f))
        layoutParams = LinearLayout.LayoutParams(
          ViewGroup.LayoutParams.WRAP_CONTENT,
          ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
          leftMargin = dp(8f)
        }
      }
      leftGroup.addView(defaultTag)
    }

    val countView = TextView(this).apply {
      text = entry.itemCount.toString()
      setTextColor(Color.parseColor("#64748B"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      typeface = Typeface.DEFAULT_BOLD
    }

    row.addView(leftGroup)
    row.addView(countView)

    row.setOnClickListener {
      selectedListId = entry.id
      refreshListSelectionStyles()
    }

    return ListOptionRowHolder(entry, row, radioOuter, radioDot, titleView)
  }

  private fun refreshListSelectionStyles() {
    for (holder in rowViews) {
      val selected = holder.entry.id == selectedListId
      holder.container.background = if (selected) {
        roundedShape("#EFF6FF", 13f, "#2563EB", 1.3f)
      } else {
        roundedShape("#F9FAFB", 13f, "#E5E7EB", 1f)
      }
      holder.radioOuter.background = if (selected) {
        roundedShape("#EFF6FF", 9f, "#2563EB", 2f)
      } else {
        roundedShape("#FFFFFF", 9f, "#94A3B8", 2f)
      }
      holder.radioDot.visibility = if (selected) View.VISIBLE else View.GONE
      holder.titleView.setTextColor(
        Color.parseColor(if (selected) "#1E40AF" else "#1F2937")
      )
      holder.titleView.typeface = if (selected) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    }
  }

  // Icono geométrico ✕ (Cancelar)
  private inner class CloseGlyphView(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.parseColor("#374151")
      strokeWidth = dpF(2.2f)
      strokeCap = Paint.Cap.ROUND
    }

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      val pad = dpF(5f)
      val w = width.toFloat()
      val h = height.toFloat()
      canvas.drawLine(pad, pad, w - pad, h - pad, paint)
      canvas.drawLine(w - pad, pad, pad, h - pad, paint)
    }
  }

  // Icono geométrico de Disquete (Guardar)
  private inner class DisketteGlyphView(context: Context) : View(context) {
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.STROKE
      strokeWidth = dpF(1.8f)
    }
    private val shutterPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.STROKE
      strokeWidth = dpF(1.4f)
    }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      style = Paint.Style.FILL
    }
    private val outerRect = RectF()
    private val shutterRect = RectF()
    private val labelRect = RectF()

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      val pad = dpF(2.5f)
      val w = width.toFloat()
      val h = height.toFloat()

      outerRect.set(pad, pad, w - pad, h - pad)
      canvas.drawRoundRect(outerRect, dpF(2.5f), dpF(2.5f), strokePaint)

      shutterRect.set(w * 0.28f, pad, w * 0.66f, h * 0.36f)
      canvas.drawRoundRect(shutterRect, dpF(1.2f), dpF(1.2f), shutterPaint)

      labelRect.set(w * 0.25f, h * 0.56f, w * 0.75f, h - pad)
      canvas.drawRoundRect(labelRect, dpF(1.2f), dpF(1.2f), fillPaint)
    }
  }
}

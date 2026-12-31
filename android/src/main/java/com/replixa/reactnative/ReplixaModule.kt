package com.replixa.reactnative

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.os.SystemClock
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.bridge.WritableMap
import io.replixa.android.Replixa
import io.replixa.core.ReplixaSubscription
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

private val WEBSITE_ID = Regex("wk_[0-9a-f]{8,32}")

class ReplixaModule(reactContext: ReactApplicationContext) : NativeReplixaSpec(reactContext) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
  private var subscription: ReplixaSubscription? = null
  private var lastOpenAt = 0L

  // Every call runs on the main thread, in the order JavaScript made it.
  override fun configure(websiteId: String, options: ReadableMap, promise: Promise) =
    onMain(promise) {
      val first = !hasReplixaClient()
      try {
        Replixa.configure(reactApplicationContext, websiteId, options.toOptions())
      } catch (e: IllegalArgumentException) {
        val code = if (WEBSITE_ID.matches(websiteId)) "INVALID_API_URL" else "INVALID_WEBSITE_ID"
        promise.reject(code, e.message ?: code, e)
        return@onMain
      } finally {
        // The client exists even when validation failed, so this cannot wait
        // for a successful call.
        if (first && hasReplixaClient()) {
          (reactApplicationContext.applicationContext as? Application)
            ?.let(ReplixaForeground::correctLateConfigure)
        }
      }
      if (subscription == null) {
        subscription = Replixa.addListener { emit(it.toMap()) }
      }
      promise.resolve(null)
    }

  override fun openChat(presentation: String, rtl: Boolean, promise: Promise) =
    onConfigured(promise) {
      val now = SystemClock.elapsedRealtime()
      val alreadyOpen =
        Replixa.client.state.value.chatOpen || ReplixaPresentationActivity.isShowing ||
          now - lastOpenAt < 600
      if (!alreadyOpen) {
        lastOpenAt = now
        val context = reactApplicationContext.currentActivity ?: reactApplicationContext
        if (presentation == "fullScreen") {
          Replixa.openChat(context)
        } else {
          val intent = Intent(context, ReplixaPresentationActivity::class.java)
            .putExtra(ReplixaPresentationActivity.EXTRA_SHEET, presentation == "sheet")
            .putExtra(ReplixaPresentationActivity.EXTRA_RTL, rtl)
          if (context !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(intent)
        }
      }
      promise.resolve(null)
    }

  override fun closeChat(promise: Promise) =
    onMain(promise) {
      lastOpenAt = 0L
      Replixa.closeChat()
      ReplixaPresentationActivity.close()
      promise.resolve(null)
    }

  override fun identify(user: ReadableMap, promise: Promise) {
    val parsed = user.toUser()
    onConfigured(promise) {
      scope.launch {
        try {
          val result = Replixa.identify(parsed)
          val map = com.facebook.react.bridge.Arguments.createMap()
          map.putBoolean("verified", result.verified)
          promise.resolve(map)
        } catch (e: CancellationException) {
          throw e
        } catch (e: Exception) {
          reject(promise, e)
        }
      }
    }
  }

  override fun setCustomData(data: ReadableMap, promise: Promise) {
    val parsed = data.toCustomData()
    onConfigured(promise) {
      Replixa.setCustomData(parsed)
      promise.resolve(null)
    }
  }

  override fun reset(promise: Promise) =
    onConfigured(promise) {
      Replixa.reset()
      promise.resolve(null)
    }

  override fun getUnreadCount(promise: Promise) =
    onMain(promise) {
      promise.resolve(if (isReplixaConfigured()) Replixa.unreadCount.value else 0)
    }

  override fun invalidate() {
    UiThreadUtil.runOnUiThread {
      subscription?.cancel()
      subscription = null
      scope.cancel()
    }
    super.invalidate()
  }

  /** SDK listeners run on a background thread. */
  private fun emit(event: WritableMap) {
    if (reactApplicationContext.hasActiveReactInstance()) {
      emitOnEvent(event)
    }
  }

  private fun onMain(promise: Promise, block: () -> Unit) {
    UiThreadUtil.runOnUiThread {
      try {
        block()
      } catch (e: Exception) {
        reject(promise, e)
      }
    }
  }

  private fun onConfigured(promise: Promise, block: () -> Unit) =
    onMain(promise) {
      if (isReplixaConfigured()) {
        block()
      } else {
        promise.reject("NOT_CONFIGURED", "Call configure(websiteId) first.")
      }
    }

  private fun reject(promise: Promise, error: Throwable) {
    val mapped = error.toMappedError()
    promise.reject(mapped.code, mapped.message, error, mapped.details)
  }
}

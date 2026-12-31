package com.replixa.reactnative

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType
import com.facebook.react.bridge.WritableMap
import io.replixa.core.ColorScheme
import io.replixa.core.LogLevel
import io.replixa.core.ReplixaApiException
import io.replixa.core.ReplixaBotCheckException
import io.replixa.core.ReplixaEvent
import io.replixa.core.ReplixaNetworkException
import io.replixa.core.ReplixaNotConfiguredException
import io.replixa.core.ReplixaOptions
import io.replixa.core.ReplixaUser

internal fun ReadableMap.stringOrNull(key: String): String? =
  if (hasKey(key) && getType(key) == ReadableType.String) getString(key) else null

internal fun ReadableMap.toOptions(): ReplixaOptions {
  var options = ReplixaOptions()
  stringOrNull("apiUrl")?.let { options = options.copy(apiUrl = it) }
  stringOrNull("locale")?.let { options = options.copy(locale = it) }
  stringOrNull("welcomeMessage")?.let { options = options.copy(welcomeMessage = it) }
  when (stringOrNull("colorScheme")) {
    "workspace" -> options = options.copy(colorScheme = ColorScheme.WORKSPACE)
    "system" -> options = options.copy(colorScheme = ColorScheme.SYSTEM)
    "light" -> options = options.copy(colorScheme = ColorScheme.LIGHT)
    "dark" -> options = options.copy(colorScheme = ColorScheme.DARK)
  }
  when (stringOrNull("logLevel")) {
    "none" -> options = options.copy(logLevel = LogLevel.NONE)
    // Android has no warning level.
    "error", "warning" -> options = options.copy(logLevel = LogLevel.ERROR)
    "info" -> options = options.copy(logLevel = LogLevel.INFO)
    "debug" -> options = options.copy(logLevel = LogLevel.DEBUG)
  }
  return options
}

internal fun ReadableMap.toUser(): ReplixaUser =
  ReplixaUser(
    userId = stringOrNull("userId"),
    email = stringOrNull("email"),
    name = stringOrNull("name"),
    phone = stringOrNull("phone"),
    avatarUrl = stringOrNull("avatarUrl"),
    signature = stringOrNull("signature"),
    signatureTs =
      if (hasKey("signatureTs") && getType("signatureTs") == ReadableType.Number) {
        getDouble("signatureTs").toLong()
      } else {
        null
      }
  )

internal fun ReadableMap.toCustomData(): Map<String, Any> {
  val result = mutableMapOf<String, Any>()
  for ((key, value) in toHashMap()) {
    when (value) {
      is String, is Boolean -> result[key] = value
      // JavaScript numbers arrive as Double: keep 3 as 3, not 3.0.
      is Number -> {
        val number = value.toDouble()
        result[key] = if (number % 1.0 == 0.0) number.toLong() else number
      }
    }
  }
  return result
}

internal class MappedError(
  val code: String,
  val message: String,
  val details: WritableMap
)

internal fun Throwable.toMappedError(): MappedError {
  val details = Arguments.createMap()
  val code = when (this) {
    is ReplixaNetworkException -> "NETWORK"
    is ReplixaApiException -> {
      details.putInt("status", httpStatus)
      details.putString("apiCode", this.code)
      requestId?.let { details.putString("requestId", it) }
      reason?.let { details.putString("reason", it) }
      "SERVER"
    }
    is ReplixaBotCheckException -> {
      details.putString("reason", reason)
      "VERIFICATION_REQUIRED"
    }
    // The facade throws IllegalStateException before configure.
    is ReplixaNotConfiguredException, is IllegalStateException -> "NOT_CONFIGURED"
    else -> "UNKNOWN"
  }
  return MappedError(code, message ?: code, details)
}

internal fun ReplixaEvent.toMap(): WritableMap {
  val map = Arguments.createMap()
  when (this) {
    is ReplixaEvent.Ready -> map.putString("type", "ready")
    is ReplixaEvent.ChatOpened -> map.putString("type", "chatOpened")
    is ReplixaEvent.ChatClosed -> map.putString("type", "chatClosed")
    is ReplixaEvent.MessageReceived -> {
      map.putString("type", "messageReceived")
      val body = Arguments.createMap()
      message.senderName?.let { body.putString("senderName", it) }
      body.putString("text", preview)
      body.putBoolean("hasAttachments", message.attachments.isNotEmpty())
      body.putString("createdAt", message.createdAt)
      map.putMap("message", body)
    }
    is ReplixaEvent.UnreadChanged -> {
      map.putString("type", "unreadChanged")
      map.putInt("count", count)
    }
    is ReplixaEvent.Error -> {
      map.putString("type", "error")
      val mapped = error.toMappedError()
      val body = Arguments.createMap()
      body.merge(mapped.details)
      body.putString("code", mapped.code)
      body.putString("message", mapped.message)
      map.putMap("error", body)
    }
  }
  return map
}

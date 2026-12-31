import Foundation
import Replixa
import SwiftUI
import UIKit

public typealias RNReplixaResolveBlock = @convention(block) (Any?) -> Void
public typealias RNReplixaRejectBlock = @convention(block) (String, String, [String: Any]) -> Void

/// The Swift side of the React Native module. Used on the main thread only.
@MainActor
@objc(RNReplixaBridge)
public final class RNReplixaBridge: NSObject {
  @objc public var onEvent: (([String: Any]) -> Void)?

  private static var configured = false

  private var subscription: ReplixaSubscription?
  /// The chat presented by this module as `sheet` or `push`.
  private weak var presented: UIViewController?
  private var chatOnScreen = false

  @objc(configure:options:resolve:reject:)
  public func configure(
    _ websiteId: String,
    options: [String: Any],
    resolve: RNReplixaResolveBlock,
    reject: RNReplixaRejectBlock
  ) {
    var parsed = ReplixaOptions()
    if let value = options["apiUrl"] as? String {
      guard let url = URL(string: value) else {
        reject("INVALID_API_URL", "apiUrl is not a URL", [:])
        return
      }
      parsed.apiUrl = url
    }
    if let value = options["colorScheme"] as? String,
      let scheme = ReplixaColorScheme(rawValue: value)
    {
      parsed.colorScheme = scheme
    }
    switch options["logLevel"] as? String {
    case "none": parsed.logLevel = ReplixaLogLevel.none
    case "error": parsed.logLevel = .error
    case "warning": parsed.logLevel = .warning
    case "info": parsed.logLevel = .info
    case "debug": parsed.logLevel = .debug
    default: break
    }
    parsed.locale = options["locale"] as? String
    parsed.welcomeMessage = options["welcomeMessage"] as? String

    // Subscribe first: `ready` is not replayed.
    subscribe()
    do {
      try Replixa.configure(websiteId: websiteId, options: parsed)
      Self.configured = true
      resolve(nil)
    } catch {
      Self.send(error, to: reject)
    }
  }

  @objc(openChat:rtl:resolve:reject:)
  public func openChat(
    _ presentation: String,
    rtl: Bool,
    resolve: RNReplixaResolveBlock,
    reject: RNReplixaRejectBlock
  ) {
    guard requireConfigured(reject) else { return }
    // Already open: nothing to do.
    if chatOnScreen || presented?.presentingViewController != nil {
      resolve(nil)
      return
    }
    guard let top = Self.topViewController() else {
      reject("PRESENTATION_FAILED", "There is no view controller to present from", [:])
      return
    }

    if presentation == "fullScreen" {
      Replixa.openChat(from: top)
    } else {
      let handle = CloseHandle()
      let host = RNReplixaHostingController(
        rootView: ReplixaChatView(onClose: { handle.close() })
      )
      handle.controller = host
      if presentation == "push" {
        host.useSlideTransition(rtl: rtl)
      } else {
        host.modalPresentationStyle = .pageSheet
        host.sheetPresentationController?.prefersGrabberVisible = true
      }
      presented = host
      top.present(host, animated: !UIAccessibility.isReduceMotionEnabled)
    }
    resolve(nil)
  }

  @objc(closeChat:)
  public func closeChat(_ resolve: RNReplixaResolveBlock) {
    Replixa.closeChat()
    presented?.presentingViewController?.dismiss(
      animated: !UIAccessibility.isReduceMotionEnabled
    )
    presented = nil
    resolve(nil)
  }

  @objc(identify:resolve:reject:)
  public func identify(
    _ user: [String: Any],
    resolve: @escaping RNReplixaResolveBlock,
    reject: @escaping RNReplixaRejectBlock
  ) {
    let parsed = ReplixaUser(
      userId: user["userId"] as? String,
      email: user["email"] as? String,
      name: user["name"] as? String,
      phone: user["phone"] as? String,
      avatarUrl: user["avatarUrl"] as? String,
      signature: user["signature"] as? String,
      signatureTs: (user["signatureTs"] as? NSNumber)?.intValue
    )
    Task { @MainActor in
      do {
        let result = try await Replixa.identify(parsed)
        resolve(["verified": result.verified, "ignoredFields": result.ignoredFields] as [String: Any])
      } catch {
        Self.send(error, to: reject)
      }
    }
  }

  @objc(setCustomData:resolve:reject:)
  public func setCustomData(
    _ data: [String: Any],
    resolve: RNReplixaResolveBlock,
    reject: RNReplixaRejectBlock
  ) {
    guard requireConfigured(reject) else { return }
    var values: [String: ReplixaValue] = [:]
    for (key, value) in data {
      if let string = value as? String {
        values[key] = .string(string)
      } else if let number = value as? NSNumber {
        // A JavaScript boolean is an NSNumber too.
        if CFGetTypeID(number) == CFBooleanGetTypeID() {
          values[key] = .bool(number.boolValue)
        } else {
          values[key] = .number(number.doubleValue)
        }
      }
    }
    Replixa.setCustomData(values)
    resolve(nil)
  }

  @objc(reset:reject:)
  public func reset(_ resolve: RNReplixaResolveBlock, reject: RNReplixaRejectBlock) {
    guard requireConfigured(reject) else { return }
    Replixa.reset()
    resolve(nil)
  }

  @objc(getUnreadCount:)
  public func getUnreadCount(_ resolve: RNReplixaResolveBlock) {
    resolve(Self.configured ? Replixa.unreadCount : 0)
  }

  @objc public func invalidate() {
    subscription?.cancel()
    subscription = nil
    onEvent = nil
  }

  // MARK: - Private

  private func requireConfigured(_ reject: RNReplixaRejectBlock) -> Bool {
    if !Self.configured {
      reject("NOT_CONFIGURED", "Call configure(websiteId) first.", [:])
    }
    return Self.configured
  }

  private func subscribe() {
    guard subscription == nil else { return }
    subscription = Replixa.addListener { [weak self] event in
      self?.emit(event)
    }
  }

  private func emit(_ event: ReplixaEvent) {
    var body: [String: Any]
    switch event {
    case .ready:
      body = ["type": "ready"]
    case .chatOpened:
      chatOnScreen = true
      body = ["type": "chatOpened"]
    case .chatClosed:
      chatOnScreen = false
      body = ["type": "chatClosed"]
    case .messageReceived(let preview):
      var message: [String: Any] = [
        "text": preview.text,
        "hasAttachments": preview.hasAttachments,
        "createdAt": ISO8601DateFormatter().string(from: preview.createdAt),
      ]
      if let senderName = preview.senderName {
        message["senderName"] = senderName
      }
      body = ["type": "messageReceived", "message": message]
    case .unreadChanged(let count):
      body = ["type": "unreadChanged", "count": count]
    case .error(let error):
      let mapped = Self.map(error)
      var details = mapped.details
      details["code"] = mapped.code
      details["message"] = mapped.message
      body = ["type": "error", "error": details]
    @unknown default:
      return
    }
    onEvent?(body)
  }

  private static func send(_ error: any Error, to reject: RNReplixaRejectBlock) {
    guard let replixaError = error as? ReplixaError else {
      reject("UNKNOWN", error.localizedDescription, [:])
      return
    }
    let mapped = map(replixaError)
    reject(mapped.code, mapped.message, mapped.details)
  }

  private static func map(
    _ error: ReplixaError
  ) -> (code: String, message: String, details: [String: Any]) {
    switch error {
    case .notConfigured:
      return ("NOT_CONFIGURED", "Call configure(websiteId) first.", [:])
    case .invalidWebsiteId:
      return ("INVALID_WEBSITE_ID", "websiteId is not a Replixa widget key", [:])
    case .insecureApiUrl:
      return ("INVALID_API_URL", "apiUrl must use https", [:])
    case .network:
      return ("NETWORK", "No connection to Replixa", [:])
    case .server(let status, let code, let message):
      return ("SERVER", message ?? code, ["status": status, "apiCode": code])
    case .verificationRequired:
      return ("VERIFICATION_REQUIRED", "The bot check could not be completed", [:])
    case .messageFailed(let code):
      return ("MESSAGE_FAILED", "A message was rejected", ["apiCode": code])
    case .sessionEnded(let reason):
      return ("SESSION_ENDED", "The server ended the session", ["reason": String(describing: reason)])
    @unknown default:
      return ("UNKNOWN", String(describing: error), [:])
    }
  }

  private static func topViewController() -> UIViewController? {
    let window = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .filter { $0.activationState != .background }
      .flatMap { $0.windows }
      .first { $0.isKeyWindow }
    var top = window?.rootViewController
    while let next = top?.presentedViewController, !next.isBeingDismissed {
      top = next
    }
    return top
  }
}

/// Lets the chat's close button dismiss the controller that hosts it.
@MainActor
private final class CloseHandle {
  weak var controller: UIViewController?

  func close() {
    controller?.presentingViewController?.dismiss(
      animated: !UIAccessibility.isReduceMotionEnabled
    )
  }
}

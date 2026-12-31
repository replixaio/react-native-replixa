#import "RNReplixa.h"

#import <React/RCTInvalidating.h>

#if __has_include(<ReactNativeReplixa/ReactNativeReplixa-Swift.h>)
#import <ReactNativeReplixa/ReactNativeReplixa-Swift.h>
#else
#import "ReactNativeReplixa-Swift.h"
#endif

@interface RNReplixa () <RCTInvalidating>
@end

@implementation RNReplixa {
  RNReplixaBridge *_bridge;
}

+ (NSString *)moduleName
{
  return @"RNReplixa";
}

// Every method runs on the main thread, in the order JavaScript called it.
- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeReplixaSpecJSI>(params);
}

- (RNReplixaBridge *)bridge
{
  if (_bridge == nil) {
    _bridge = [RNReplixaBridge new];
    __weak RNReplixa *weakSelf = self;
    _bridge.onEvent = ^(NSDictionary *event) {
      [weakSelf emitOnEvent:event];
    };
  }
  return _bridge;
}

- (void)invalidate
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [self->_bridge invalidate];
    self->_bridge = nil;
  });
}

typedef void (^RNReplixaFailure)(NSString *, NSString *, NSDictionary *);

static RNReplixaFailure RNReplixaReject(RCTPromiseRejectBlock reject)
{
  return ^(NSString *code, NSString *message, NSDictionary *details) {
    reject(code, message, [NSError errorWithDomain:@"RNReplixa" code:0 userInfo:details]);
  };
}

- (void)configure:(NSString *)websiteId
          options:(NSDictionary *)options
          resolve:(RCTPromiseResolveBlock)resolve
           reject:(RCTPromiseRejectBlock)reject
{
  [[self bridge] configure:websiteId
                   options:options
                   resolve:^(id value) { resolve(value); }
                    reject:RNReplixaReject(reject)];
}

- (void)openChat:(NSString *)presentation
             rtl:(BOOL)rtl
         resolve:(RCTPromiseResolveBlock)resolve
          reject:(RCTPromiseRejectBlock)reject
{
  [[self bridge] openChat:presentation
                      rtl:rtl
                  resolve:^(id value) { resolve(value); }
                   reject:RNReplixaReject(reject)];
}

- (void)closeChat:(RCTPromiseResolveBlock)resolve
           reject:(RCTPromiseRejectBlock)reject
{
  [[self bridge] closeChat:^(id value) { resolve(value); }];
}

- (void)identify:(NSDictionary *)user
         resolve:(RCTPromiseResolveBlock)resolve
          reject:(RCTPromiseRejectBlock)reject
{
  [[self bridge] identify:user
                  resolve:^(id value) { resolve(value); }
                   reject:RNReplixaReject(reject)];
}

- (void)setCustomData:(NSDictionary *)data
              resolve:(RCTPromiseResolveBlock)resolve
               reject:(RCTPromiseRejectBlock)reject
{
  [[self bridge] setCustomData:data
                       resolve:^(id value) { resolve(value); }
                        reject:RNReplixaReject(reject)];
}

- (void)reset:(RCTPromiseResolveBlock)resolve
       reject:(RCTPromiseRejectBlock)reject
{
  [[self bridge] reset:^(id value) { resolve(value); }
                reject:RNReplixaReject(reject)];
}

- (void)getUnreadCount:(RCTPromiseResolveBlock)resolve
                reject:(RCTPromiseRejectBlock)reject
{
  [[self bridge] getUnreadCount:^(id value) { resolve(value); }];
}

@end

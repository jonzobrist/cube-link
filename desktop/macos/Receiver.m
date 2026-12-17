#import <Cocoa/Cocoa.h>
#import <ApplicationServices/ApplicationServices.h>
#import <IOKit/IOKitLib.h>
#import <IOKit/serial/IOSerialKeys.h>
#include <fcntl.h>
#include <sys/ioctl.h>
#include <termios.h>
#include <unistd.h>
#include <errno.h>

static NSArray<NSString *> *boards(void) {
    NSMutableArray *paths=[NSMutableArray array];
    io_iterator_t iter;
    if (IOServiceGetMatchingServices(kIOMainPortDefault,IOServiceMatching(kIOSerialBSDServiceValue),&iter)!=KERN_SUCCESS)
        return paths;
    io_object_t entry;
    while ((entry=IOIteratorNext(iter))) {
        IOOptionBits flags=kIORegistryIterateRecursively|kIORegistryIterateParents;
        NSNumber *vendor=CFBridgingRelease(IORegistryEntrySearchCFProperty(entry,kIOServicePlane,CFSTR("idVendor"),NULL,flags));
        NSNumber *product=CFBridgingRelease(IORegistryEntrySearchCFProperty(entry,kIOServicePlane,CFSTR("idProduct"),NULL,flags));
        NSString *path=CFBridgingRelease(IORegistryEntryCreateCFProperty(entry,CFSTR(kIOCalloutDeviceKey),NULL,0));
        if (vendor.intValue==0x303a && product.intValue==0x1001 && [path hasPrefix:@"/dev/cu."])
            [paths addObject:path];
        IOObjectRelease(entry);
    }
    IOObjectRelease(iter);
    return paths;
}

static NSString *phrase(NSData *line) {
    NSString *s=[[NSString alloc] initWithData:line encoding:NSASCIIStringEncoding];
    if (![s hasPrefix:@"CUBE_TEXT "] || s.length<11 || s.length>490) return nil;
    for (NSUInteger i=10;i<s.length;i++) {
        unichar c=[s characterAtIndex:i];
        if (c<32 || c>126) return nil;
    }
    return [s substringFromIndex:10];
}

static BOOL cubeTypePhrase(NSString *text,pid_t target) {
    if (!AXIsProcessTrusted() || target<=0 || target==getpid()) return NO;
    if (CGEventSourceFlagsState(kCGEventSourceStateCombinedSessionState) &
        (kCGEventFlagMaskCommand|kCGEventFlagMaskControl|kCGEventFlagMaskAlternate|kCGEventFlagMaskShift)) return NO;
    if (!text) {
        for (int down=1;down>=0;down--) {
            CGEventRef e=CGEventCreateKeyboardEvent(NULL,36,down);
            if (!e) return NO;
            CGEventSetFlags(e,0);
            CGEventPostToPid(target,e);
            CFRelease(e);
        }
        return YES;
    }
    for (NSUInteger i=0;i<text.length;i++) {
        if (NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier!=target) return NO;
        unichar c=[text characterAtIndex:i];
        for (int down=1;down>=0;down--) {
            CGEventRef e=CGEventCreateKeyboardEvent(NULL,0,down);
            if (!e) return NO;
            CGEventSetFlags(e,0);
            CGEventKeyboardSetUnicodeString(e,1,&c);
            CGEventPostToPid(target,e);
            CFRelease(e);
        }
        usleep(2000);
    }
    return YES;
}

@interface Receiver : NSObject<NSApplicationDelegate> {
    NSWindow *window;
    NSPopUpButton *ports;
    NSButton *toggle,*refresh;
    NSTextField *status;
    NSMutableData *line;
    NSTimer *timer;
    int fd;
    NSTimeInterval heartbeat;
    pid_t target;
}
@end

@implementation Receiver
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender { return YES; }
- (void)applicationDidFinishLaunching:(NSNotification *)note {
    fd=-1;
    window=[[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,438,252)
        styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable
        backing:NSBackingStoreBuffered defer:NO];
    window.title=@"Cube Link STT";
    window.releasedWhenClosed=NO;
    NSTextField *title=[NSTextField labelWithString:@"Select your ESP32 USB display"];
    title.font=[NSFont boldSystemFontOfSize:16];
    title.frame=NSMakeRect(24,199,390,27);
    ports=[[NSPopUpButton alloc] initWithFrame:NSMakeRect(20,156,285,32) pullsDown:NO];
    ports.target=self;
    ports.action=@selector(selected:);
    refresh=[NSButton buttonWithTitle:@"Refresh" target:self action:@selector(scan:)];
    refresh.frame=NSMakeRect(307,156,110,32);
    toggle=[NSButton buttonWithTitle:@"Start typing" target:self action:@selector(toggle:)];
    toggle.frame=NSMakeRect(18,112,402,34);
    status=[NSTextField wrappingLabelWithString:@""];
    status.frame=NSMakeRect(24,46,390,60);
    NSTextField *hint=[NSTextField labelWithString:@"Stop before switching to a sensitive window."];
    hint.textColor=NSColor.secondaryLabelColor;
    hint.frame=NSMakeRect(24,16,390,22);
    for (NSView *v in @[title,ports,refresh,toggle,status,hint]) [window.contentView addSubview:v];
    [self scan:nil];
    [window center];
    [window makeKeyAndOrderFront:nil];
    [NSApp activateIgnoringOtherApps:YES];
}
- (void)selected:(id)sender {
    toggle.enabled=ports.indexOfSelectedItem>=0;
    status.stringValue=ports.numberOfItems ? @"Choose only a trusted display." : @"Connect the cube with a USB data cable, then click Refresh.";
}
- (void)scan:(id)sender {
    [ports removeAllItems];
    [ports addItemsWithTitles:boards()];
    if (ports.numberOfItems>1) [ports selectItemAtIndex:-1];
    [self selected:nil];
}
- (void)stop:(NSString *)message {
    [timer invalidate];
    if (fd>=0) close(fd);
    fd=-1;
    ports.enabled=refresh.enabled=YES;
    toggle.title=@"Start typing";
    status.stringValue=message;
}
- (void)toggle:(id)sender {
    if (fd>=0) { [self stop:@"Stopped."]; return; }
    NSDictionary *options=@{(__bridge NSString *)kAXTrustedCheckOptionPrompt:@YES};
    if (!AXIsProcessTrustedWithOptions((__bridge CFDictionaryRef)options)) {
        status.stringValue=@"Allow Cube Link STT in Privacy & Security → Accessibility, then start again.";
        return;
    }
    fd=open(ports.titleOfSelectedItem.fileSystemRepresentation,O_RDWR|O_NOCTTY|O_NONBLOCK);
    struct termios config;
    if (fd<0 || ioctl(fd,TIOCEXCL)<0 || tcgetattr(fd,&config)<0) {
        [self stop:@"Cannot open the USB display. Close other serial apps and refresh."];
        return;
    }
    cfmakeraw(&config);
    cfsetspeed(&config,B115200);
    config.c_cflag|=CLOCAL|CREAD;
    if (tcsetattr(fd,TCSANOW,&config)<0) { [self stop:@"Serial setup failed."]; return; }
    tcflush(fd,TCIFLUSH);
    line=[NSMutableData data];
    ports.enabled=refresh.enabled=NO;
    toggle.title=@"Stop typing";
    heartbeat=0;
    status.stringValue=@"Ready. Click in a document, then turn on the microphone on your phone.";
    timer=[NSTimer scheduledTimerWithTimeInterval:0.045 target:self selector:@selector(poll:) userInfo:nil repeats:YES];
}
- (void)poll:(NSTimer *)sender {
    NSTimeInterval now=NSProcessInfo.processInfo.systemUptime;
    if (now>=heartbeat) {
        if (write(fd,"RE",2)!=2) { [self stop:@"USB disconnected. Reconnect and refresh."]; return; }
        heartbeat=now+1;
    }
    unsigned char buf[2048];
    ssize_t n=read(fd,buf,sizeof(buf));
    if (n<0 && errno!=EAGAIN && errno!=EINTR) { [self stop:@"USB disconnected. Reconnect and refresh."]; return; }
    for (ssize_t i=0;i<n;i++) {
        if (!line.length) target=NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier;
        if (buf[i]!=10) {
            if (line.length<512) [line appendBytes:buf+i length:1];
            continue;
        }
        BOOL enter=[line isEqualToData:[@"CUBE_ENTER" dataUsingEncoding:NSASCIIStringEncoding]];
        NSString *text=phrase(line);
        [line setLength:0];
        if (!text && !enter) continue;
        if (!cubeTypePhrase(text,target)) {
            [self stop:@"Typing paused. Check Accessibility, focus a document and release modifier keys."];
            return;
        }
        status.stringValue=@"Phrase sent. Listening for the next phrase.";
    }
}
@end

int main(int argc,const char **argv) {
    @autoreleasepool {
        if (argc==2 && !strcmp(argv[1],"--test")) {
            for (NSString *s in @[@"boot",@"CUBE_TEXT x\r",@"CUBE_TEXT x\n",@"CUBE_TEXT "])
                if (phrase([s dataUsingEncoding:NSASCIIStringEncoding])) return 1;
            return [phrase([@"CUBE_TEXT hello " dataUsingEncoding:NSASCIIStringEncoding]) isEqualToString:@"hello "]?0:1;
        }
        NSApplication *app=[NSApplication sharedApplication];
        Receiver *delegate=[Receiver new];
        app.delegate=delegate;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        [app run];
    }
    return 0;
}

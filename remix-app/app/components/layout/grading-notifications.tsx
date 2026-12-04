import { useEffect, useRef, useState } from "react";
import { useFetcher, useNavigate } from "react-router";
import { Bell, Check, CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";

interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  message: string;
  targetUrl: string;
  readAt: Date | null;
  createdAt: Date;
}

interface NotificationList {
  notifications: NotificationItem[];
  unreadCount: number;
  error?: string | null;
}

interface MarkNotificationResult {
  success?: boolean;
  notificationId?: string;
  markedAllAsRead?: boolean;
  targetUrl?: string;
  error?: string;
}

function formatNotificationMessage(notification: NotificationItem) {
  const legacyBulkReminder = notification.kind === "ATTENDANCE_RECORDING_LINK_REMINDER"
    && !notification.message.includes("\n")
    && /^Bạn còn \d+ buổi học chưa có link ghi hình: /.test(notification.message);
  if (!legacyBulkReminder) return notification.message;

  return notification.message.replace(": ", ":\n• ").replace(/; /g, "\n• ");
}

export function GradingNotifications({
  attendanceLayout = false,
  showTrigger = true,
}: {
  attendanceLayout?: boolean;
  showTrigger?: boolean;
}) {
  const navigate = useNavigate();
  const listFetcher = useFetcher<NotificationList>();
  const markFetcher = useFetcher<MarkNotificationResult>();
  const listFetcherRef = useRef(listFetcher);
  const navigateRef = useRef(navigate);
  const openNotificationRef = useRef<(notificationId: string) => void>(() => {});
  const [isOpen, setIsOpen] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const handledNotificationId = useRef<string | null>(null);
  const handledMarkAllResult = useRef<MarkNotificationResult | null>(null);
  const hasHandledInitialNotifications = useRef(false);
  const knownNotificationIds = useRef(new Set<string>());
  const openNotification = (notificationId: string) => {
    if (markFetcher.state !== "idle") return;
    handledNotificationId.current = null;
    setOpeningId(notificationId);
    markFetcher.submit(
      { notificationId },
      { method: "post", action: "/api/notifications" },
    );
  };
  const markAllAsRead = () => {
    if (markFetcher.state !== "idle") return;
    setOpeningId(null);
    markFetcher.submit(
      { markAllAsRead: "true" },
      { method: "post", action: "/api/notifications" },
    );
  };

  listFetcherRef.current = listFetcher;
  navigateRef.current = navigate;
  openNotificationRef.current = openNotification;

  useEffect(() => {
    const refresh = () => listFetcherRef.current.load("/api/notifications");
    refresh();
    const intervalId = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isOpen]);

  useEffect(() => {
    if (
      listFetcher.state !== "idle"
      || !listFetcher.data
      || listFetcher.data.error
    ) return;

    const unreadNotifications = listFetcher.data.notifications.filter(({ readAt }) => !readAt);
    const notificationsToToast = hasHandledInitialNotifications.current
      ? unreadNotifications.filter(({ id }) => !knownNotificationIds.current.has(id))
      : unreadNotifications;
    for (const notification of listFetcher.data.notifications) {
      knownNotificationIds.current.add(notification.id);
    }
    hasHandledInitialNotifications.current = true;
    notificationsToToast.slice(0, 3).forEach((notification) => {
      toast(notification.title, {
        className: "grading-notification-toast",
        description: formatNotificationMessage(notification),
        duration: 8_000,
        action: {
          label: notification.kind === "ACCOUNT_ACTIVATION_REQUEST"
            ? "Xem tài khoản"
            : notification.kind === "ACCOUNT_ACTIVATED"
              ? "Xem lớp học"
              : notification.kind.endsWith("_GRADING_REQUEST")
                ? "Chấm bài"
                : "Xem kết quả",
          onClick: () => openNotificationRef.current(notification.id),
        },
      });
    });

    if (notificationsToToast.length > 3) {
      toast("Có thêm thông báo mới", {
        className: "grading-notification-toast",
        description: `Bạn có thêm ${notificationsToToast.length - 3} thông báo mới chưa đọc.`,
        duration: 8_000,
        action: {
          label: "Mở hộp thư",
          onClick: () => setIsOpen(true),
        },
      });
    }
  }, [listFetcher.data, listFetcher.state]);

  useEffect(() => {
    const result = markFetcher.data;
    if (
      markFetcher.state !== "idle"
      || !result?.success
    ) return;

    if (result.markedAllAsRead) {
      if (handledMarkAllResult.current === result) return;
      handledMarkAllResult.current = result;
      listFetcherRef.current.load("/api/notifications");
      toast.success("Đã đánh dấu tất cả thông báo là đã đọc.");
      return;
    }

    if (
      !result.notificationId
      || !result.targetUrl
      || result.notificationId !== openingId
      || handledNotificationId.current === result.notificationId
    ) return;
    handledNotificationId.current = result.notificationId;
    listFetcherRef.current.load("/api/notifications");
    navigateRef.current(result.targetUrl);
  }, [markFetcher.data, markFetcher.state, openingId]);

  const notifications = listFetcher.data?.notifications ?? [];
  const unreadCount = listFetcher.data?.unreadCount ?? 0;

  if (!showTrigger) return null;

  return (
    <div className={`fixed right-4 z-50 ${attendanceLayout ? "top-[68px] lg:top-3" : "top-3"}`}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={unreadCount > 0 ? `Thông báo, ${unreadCount} chưa đọc` : "Thông báo"}
        aria-expanded={isOpen}
        aria-controls="grading-notifications-panel"
        onClick={() => setIsOpen((open) => !open)}
        className={`relative rounded-lg shadow-sm ${attendanceLayout ? "h-9 w-9 border-gray-200 bg-white text-gray-700 hover:bg-gray-50" : "h-11 w-11 bg-background"}`}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {isOpen && (
        <section
          id="grading-notifications-panel"
          role="dialog"
          aria-label="Thông báo"
          className="absolute right-0 top-14 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-lg border bg-background shadow-xl"
        >
          <header className="flex items-start justify-between gap-2 border-b px-4 py-3">
            <div className="min-w-0">
              <h2 className="font-semibold">Thông báo</h2>
              <span className="mt-1 block text-xs text-muted-foreground">
                {unreadCount > 0 ? `${unreadCount} chưa đọc` : "Đã cập nhật"}
              </span>
            </div>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={markFetcher.state !== "idle"}
                onClick={markAllAsRead}
                className="h-8 shrink-0 gap-1 px-2 text-xs hover:bg-destructive/10 hover:text-destructive"
              >
                {markFetcher.state !== "idle" && !openingId
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  : <CheckCheck className="h-3.5 w-3.5" />}
                {markFetcher.state !== "idle" && !openingId
                  ? "Đang cập nhật..."
                  : "Đánh dấu tất cả là đã đọc"}
              </Button>
            )}
          </header>
          {markFetcher.data?.error && (
            <p role="alert" className="border-b bg-destructive/5 px-4 py-2 text-sm text-destructive">
              {markFetcher.data.error}
            </p>
          )}
          {listFetcher.data?.error ? (
            <p role="alert" className="p-4 text-sm text-destructive">{listFetcher.data.error}</p>
          ) : listFetcher.state === "loading" && notifications.length === 0 ? (
            <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />Đang tải thông báo...
            </div>
          ) : notifications.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Bạn chưa có thông báo nào.</p>
          ) : (
            <ul className="max-h-[min(70vh,28rem)] divide-y overflow-y-auto">
              {notifications.map((notification) => {
                const isOpening = openingId === notification.id && markFetcher.state !== "idle";
                return (
                  <li key={notification.id}>
                    <button
                      type="button"
                      disabled={markFetcher.state !== "idle"}
                      onClick={() => openNotification(notification.id)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-wait ${notification.readAt ? "" : "bg-primary/[0.04]"}`}
                    >
                      <span className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${notification.readAt ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>
                        {isOpening
                          ? <Loader2 className="h-4 w-4 animate-spin" />
                          : notification.readAt
                            ? <Check className="h-4 w-4" />
                            : <Bell className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{notification.title}</span>
                        <span className="mt-0.5 block whitespace-pre-line text-sm leading-5 text-muted-foreground">{formatNotificationMessage(notification)}</span>
                        <time className="mt-1.5 block text-xs text-muted-foreground" dateTime={new Date(notification.createdAt).toISOString()}>
                          {new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(notification.createdAt))}
                        </time>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

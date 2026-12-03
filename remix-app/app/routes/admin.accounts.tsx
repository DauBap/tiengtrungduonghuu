import { useCallback, useEffect, useState } from "react";
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import type { Role } from "@prisma/client";
import { useLoaderData, useFetcher, Form, Link, useRevalidator, useSearchParams } from "react-router";
import { requireRole } from "~/lib/session.server";
import { prisma } from "~/lib/prisma.server";
import { DEFAULT_ACCOUNT_PASSWORD } from "~/lib/account-credentials";
import bcrypt from "bcryptjs";
import { AppShell } from "~/components/layout/app-shell";
import { StatCard } from "~/components/common/stat-card";
import { Overlay } from "~/components/common/overlay";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Badge } from "~/components/ui/badge";
import { Switch } from "~/components/ui/switch";
import { Plus, Pencil, Trash2, X, Users, GraduationCap, ShieldCheck, LockKeyhole, LockKeyholeOpen, Search, Loader2, CheckCircle2, Clock3 } from "lucide-react";
import { cn } from "~/lib/utils";
import { toast } from "sonner";

// createdAt là Date: React Router 7 serialize loader bằng turbo-stream nên Date
// đi qua nguyên vẹn, không bị đổi thành string như JSON.stringify.
// role dùng nguyên enum Role của Prisma; loader đã lọc `in: ["teacher","student"]`
// nhưng TS không suy ra được điều đó từ kiểu trả về.
type PresenceStatus = "online" | "offline";
type UserRecord = { id: string; email: string; name: string; phone: string | null; role: Role; isActive: boolean; isActivated: boolean; createdAt: Date; presence: PresenceStatus };
type ModalMode = "create" | "edit" | "delete" | "toggle" | "activate" | null;

const ROLE_LABEL: Record<string, string> = { teacher: "Giáo viên", student: "Học viên" };
const ROLE_BADGE: Record<string, string> = { teacher: "bg-accent/15 text-accent border-accent/30", student: "bg-primary/10 text-primary border-primary/30" };
function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function parsePhone(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim();
  if (!raw) return { phone: null, error: null };
  if (!/^[+\d\s().-]+$/.test(raw)) return { phone: null, error: "Số điện thoại chỉ được chứa chữ số và ký tự định dạng hợp lệ." };
  const phone = raw.replace(/\D/g, "");
  if (phone.length < 9 || phone.length > 15) return { phone: null, error: "Số điện thoại cần có từ 9 đến 15 chữ số." };
  return { phone, error: null };
}

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["admin"]);
  const users = await prisma.user.findMany({
    where: { role: { in: ["teacher", "student"] }, deletedAt: null },
    select: { id: true, email: true, name: true, phone: true, role: true, isActive: true, isActivated: true, createdAt: true, lastSeenAt: true },
    orderBy: { createdAt: "desc" },
  });
  const onlineSince = Date.now() - 2 * 60 * 1000;
  return {
    user,
    users: users.map((account) => ({
      ...account,
      presence: account.isActive && account.isActivated && account.lastSeenAt && account.lastSeenAt.getTime() >= onlineSince
        ? "online" as const
        : "offline" as const,
    })),
  };
}

export async function action({ request }: ActionFunctionArgs) {
  const admin = await requireRole(request, ["admin"]);
  const formData = await request.formData();
  const intent = String(formData.get("intent"));

  if (intent === "create") {
    const email = String(formData.get("email")).toLowerCase().trim();
    const name = String(formData.get("name")).trim();
    const role = String(formData.get("role")) as "teacher" | "student";
    const { phone, error } = parsePhone(formData.get("phone"));
    if (error) return { error };
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return { error: "Email đã được sử dụng" };
    await prisma.user.create({
      data: {
        email,
        name,
        phone,
        password: await bcrypt.hash(DEFAULT_ACCOUNT_PASSWORD, 10),
        role,
        mustChangePassword: true,
      },
    });
    return { success: true };
  }

  if (intent === "edit") {
    const userId = String(formData.get("userId"));
    const email = String(formData.get("email")).toLowerCase().trim();
    const name = String(formData.get("name")).trim();
    const password = String(formData.get("password"));
    const role = String(formData.get("role")) as "teacher" | "student";
    const { phone, error } = parsePhone(formData.get("phone"));
    if (error) return { error };
    const data: Record<string, unknown> = { email, name, phone, role };
    if (password.trim()) data.password = await bcrypt.hash(password, 10);
    await prisma.user.update({ where: { id: userId }, data });
    return { success: true };
  }

  if (intent === "toggle") {
    const userId = String(formData.get("userId"));
    const isActive = formData.get("isActive") === "true";
    await prisma.user.update({ where: { id: userId }, data: { isActive: !isActive } });
    return { success: true };
  }

  if (intent === "activate") {
    const userId = String(formData.get("userId") ?? "").trim();
    if (!userId) return { error: "Không tìm thấy tài khoản cần kích hoạt." };
    return prisma.$transaction(async (tx) => {
      const student = await tx.user.findFirst({
        where: { id: userId, role: "student", isActivated: false, deletedAt: null },
        select: {
          id: true,
          name: true,
          email: true,
          enrollments: {
            orderBy: { createdAt: "asc" },
            select: { class: { select: { teacherId: true } } },
          },
        },
      });
      if (!student) return { error: "Tài khoản không còn ở trạng thái chờ kích hoạt." };

      const activationRequests = await tx.userNotification.findMany({
        where: { kind: "ACCOUNT_ACTIVATION_REQUEST", entityId: student.id },
        select: { actorId: true },
      });
      const result = await tx.user.updateMany({
        where: { id: student.id, isActivated: false, deletedAt: null },
        data: { isActivated: true },
      });
      if (result.count === 0) return { error: "Tài khoản không còn ở trạng thái chờ kích hoạt." };

      await tx.userNotification.updateMany({
        where: { kind: "ACCOUNT_ACTIVATION_REQUEST", entityId: student.id, readAt: null },
        data: { readAt: new Date() },
      });
      const requestTeacherIds = activationRequests
        .map(({ actorId }) => actorId)
        .filter((teacherId): teacherId is string => teacherId !== null);
      const teacherIds = [...new Set([
        ...requestTeacherIds,
        ...student.enrollments
          .map(({ class: studentClass }) => studentClass?.teacherId)
          .filter((teacherId): teacherId is string => typeof teacherId === "string"),
      ])];
      if (teacherIds.length > 0) {
        await tx.userNotification.createMany({
          data: teacherIds.map((teacherId) => ({
            recipientId: teacherId,
            actorId: admin.id,
            kind: "ACCOUNT_ACTIVATED",
            title: "Tài khoản học viên đã được kích hoạt",
            message: `${student.name} (${student.email}) đã được quản trị viên kích hoạt và hiện có thể đăng nhập.`,
            targetUrl: "/teacher/classes",
            entityId: student.id,
          })),
        });
      }
      return { success: true };
    });
  }

  if (intent === "delete") {
    const userId = String(formData.get("userId"));
    await prisma.user.update({ where: { id: userId }, data: { deletedAt: new Date() } });
    return { success: true };
  }

  return null;
}

// ── Modal component ──
function Modal({ mode, user, onClose }: { mode: ModalMode; user: UserRecord | null; onClose: () => void }) {
  const fetcher = useFetcher<{ error?: string; success?: boolean }>();
  const [role, setRole] = useState<"teacher" | "student">(user?.role === "teacher" ? "teacher" : "student");
  const isLoading = fetcher.state !== "idle";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.success) {
      if (mode === "edit") toast.success("Đã lưu thay đổi tài khoản.");
      if (mode === "activate") toast.success("Đã kích hoạt tài khoản.");
      onClose();
    }
  }, [fetcher.state, fetcher.data, mode, onClose]);

  if (!mode) return null;

  if (mode === "activate") {
    return (
      <Overlay onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">Xác nhận kích hoạt</h2>
              <p className="mt-1 text-sm text-muted-foreground">{user?.name} · {user?.email}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Đóng" className="text-muted-foreground hover:text-foreground">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="rounded-lg border border-warning/30 bg-warning/5 p-4 text-sm">
            Sau khi kích hoạt, học viên có thể đăng nhập bằng Mật khẩu mặc định và sẽ được yêu cầu đổi mật khẩu ở lần đăng nhập đầu tiên.
          </div>
          {fetcher.data?.error && <p role="alert" className="text-sm text-destructive">{fetcher.data.error}</p>}
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="activate" />
            <input type="hidden" name="userId" value={user?.id} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-4 w-4" />}
                Xác nhận kích hoạt
              </Button>
            </div>
          </fetcher.Form>
        </div>
      </Overlay>
    );
  }

  if (mode === "toggle") {
    return (
      <Overlay onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-bold">{user?.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}</h2>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-5 w-5" /></button>
          </div>
          <div className={cn("rounded-lg border p-4 text-sm", user?.isActive ? "border-warning/30 bg-warning/5 text-warning" : "border-success/30 bg-success/5 text-success")}>
            <p>Tài khoản <strong>{user?.name}</strong> sẽ {user?.isActive ? "bị khóa" : "được mở khóa"}.</p>
          </div>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="toggle" />
            <input type="hidden" name="userId" value={user?.id} />
            <input type="hidden" name="isActive" value={String(user?.isActive)} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
              <Button type="submit" variant={user?.isActive ? "destructive" : "default"} disabled={isLoading}>
                {isLoading && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                {user?.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}
              </Button>
            </div>
          </fetcher.Form>
        </div>
      </Overlay>
    );
  }

  if (mode === "delete") {
    return (
      <Overlay onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-bold">Xóa tài khoản</h2>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-5 w-5" /></button>
          </div>
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <p>Xóa tài khoản <strong>{user?.name}</strong>? Dữ liệu vẫn được lưu trữ.</p>
          </div>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="delete" />
            <input type="hidden" name="userId" value={user?.id} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
              <Button type="submit" variant="destructive" disabled={isLoading}>
                {isLoading && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Xóa tài khoản
              </Button>
            </div>
          </fetcher.Form>
        </div>
      </Overlay>
    );
  }

  const isEdit = mode === "edit";
  return (
    <Overlay onClose={onClose} className="max-w-xl">
      <fetcher.Form method="post" className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight">
              {isEdit ? "Chỉnh sửa tài khoản" : "Tạo tài khoản mới"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isEdit
                ? "Cập nhật thông tin đăng nhập và vai trò của tài khoản."
                : "Tạo thông tin đăng nhập cho giáo viên hoặc học viên."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            aria-label="Đóng"
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {fetcher.data?.error && (
          <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}
        <input type="hidden" name="intent" value={isEdit ? "edit" : "create"} />
        {isEdit && <input type="hidden" name="userId" value={user?.id} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="name">Họ tên <span className="text-destructive">*</span></Label>
            <Input id="name" name="name" defaultValue={user?.name} placeholder="Nguyễn Văn A" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email <span className="text-destructive">*</span></Label>
            <Input id="email" name="email" type="email" defaultValue={user?.email} placeholder="nguyen@example.com" required />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {role === "student" && (
            <div className="space-y-2">
              <Label htmlFor="phone">Số điện thoại Zalo</Label>
              <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={user?.phone ?? ""} placeholder="0912 345 678" />
              <p className="text-xs text-muted-foreground">Dùng để mở cuộc trò chuyện Zalo từ bảng điều khiển giáo viên.</p>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="role">Vai trò <span className="text-destructive">*</span></Label>
            <Select value={role} onValueChange={(v) => setRole(v as "teacher" | "student")} name="role">
              <SelectTrigger id="role"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="teacher">Giáo viên</SelectItem>
                <SelectItem value="student">Học viên</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        {isEdit ? (
          <div className="space-y-2">
            <Label htmlFor="password">
              Mật khẩu <span className="text-muted-foreground font-normal text-xs">(để trống nếu không đổi)</span>
            </Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" placeholder="Nhập mật khẩu mới" />
          </div>
        ) : (
          <div className="rounded-md border bg-muted/40 px-3.5 py-3">
            <p className="text-sm font-medium text-foreground">
              Mật khẩu mặc định: <span className="font-semibold tabular-nums">123456</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Người dùng cần đổi mật khẩu sau lần đăng nhập đầu tiên.
            </p>
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading} className="w-full sm:w-auto">
            Hủy
          </Button>
          <Button type="submit" disabled={isLoading} className="w-full sm:w-auto">
            {isLoading && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {isEdit ? "Lưu thay đổi" : "Tạo tài khoản"}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}

export default function AccountsPage() {
  const { user, users } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const revalidator = useRevalidator();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [statusTab, setStatusTab] = useState<"ACTIVE" | "LOCKED" | "PENDING">(
    () => searchParams.get("status") === "PENDING" ? "PENDING" : "ACTIVE",
  );
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null);

  useEffect(() => {
    if (searchParams.get("status") === "PENDING") setStatusTab("PENDING");
  }, [searchParams]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (revalidator.state === "idle") revalidator.revalidate();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [revalidator]);

  const open = (mode: ModalMode, u: UserRecord | null = null) => { setSelectedUser(u); setModalMode(mode); };
  const closeModal = useCallback(() => { setModalMode(null); setSelectedUser(null); }, []);

  const filtered = users.filter((u) => {
    if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
    if (onlineOnly && u.presence !== "online") return false;
    if (statusTab === "ACTIVE" && (!u.isActivated || !u.isActive)) return false;
    if (statusTab === "LOCKED" && (!u.isActivated || u.isActive)) return false;
    if (statusTab === "PENDING" && u.isActivated) return false;
    if (search) { const q = search.toLowerCase(); return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q); }
    return true;
  });

  const teacherCount = users.filter((u) => u.role === "teacher").length;
  const studentCount = users.filter((u) => u.role === "student").length;
  const lockedCount = users.filter((u) => u.isActivated && !u.isActive).length;
  const pendingCount = users.filter((u) => !u.isActivated).length;
  const activeCount = users.filter((u) => u.isActivated && u.isActive).length;

  return (
    <>
      <AppShell user={user}>
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Quản lý tài khoản</h1>
              <p className="text-muted-foreground text-sm mt-1">Tạo và quản lý tài khoản giáo viên và học viên.</p>
            </div>
            <Button onClick={() => open("create")}><Plus className="h-4 w-4 mr-1.5" />Tạo tài khoản</Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Tổng tài khoản" value={users.length} icon={Users} accent="primary" />
            <StatCard label="Giáo viên" value={teacherCount} icon={ShieldCheck} accent="accent" />
            <StatCard label="Học viên" value={studentCount} icon={GraduationCap} accent="success" />
            <StatCard label="Đang bị khóa" value={lockedCount} icon={LockKeyhole} accent="warning" />
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Tìm theo tên hoặc email..." className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-full sm:w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả vai trò</SelectItem>
                <SelectItem value="teacher">Giáo viên</SelectItem>
                <SelectItem value="student">Học viên</SelectItem>
              </SelectContent>
            </Select>
            <div className={cn(
              "flex min-h-10 items-center justify-between gap-3 rounded-md border px-3 py-2 transition-colors sm:w-auto",
              onlineOnly && "border-success/30 bg-success/10",
            )}>
              <Label htmlFor="accounts-online-only" className={cn("cursor-pointer text-sm font-medium", onlineOnly && "text-success")}>Đang online</Label>
              <Switch
                id="accounts-online-only"
                checked={onlineOnly}
                onCheckedChange={setOnlineOnly}
                aria-label="Chỉ hiện tài khoản đang online"
                className="data-[state=checked]:bg-success"
              />
            </div>
          </div>

          <Card>
            <CardHeader className="space-y-3 pb-3">
              <CardTitle className="text-base">Danh sách tài khoản <span className="text-sm font-normal text-muted-foreground">({filtered.length})</span></CardTitle>
              <div role="tablist" aria-label="Trạng thái tài khoản" className="flex flex-wrap gap-2 border-b">
                {([
                  ["ACTIVE", "Đang hoạt động", activeCount],
                  ["LOCKED", "Đang bị khóa", lockedCount],
                  ["PENDING", "Chưa được kích hoạt", pendingCount],
                ] as const).map(([tab, label, count]) => (
                  <button
                    key={tab}
                    type="button"
                    id={`accounts-tab-${tab.toLowerCase()}`}
                    role="tab"
                    aria-selected={statusTab === tab}
                    aria-controls="accounts-status-panel"
                    onClick={() => setStatusTab(tab)}
                    className={cn(
                      "min-h-10 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      statusTab === tab
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label} <span className="ml-1 tabular-nums text-xs">{count}</span>
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent
              id="accounts-status-panel"
              role="tabpanel"
              aria-labelledby={`accounts-tab-${statusTab.toLowerCase()}`}
              className="min-h-[65vh] p-0 [&>div]:max-h-[65vh]"
            >
              {filtered.length === 0 ? (
                <div className="flex min-h-[65vh] flex-col items-center justify-center py-16 text-center">
                  <Users className="h-10 w-10 text-muted-foreground mb-3" />
                  <p className="text-sm font-medium">
                    {onlineOnly ? "Không có tài khoản đang online" : "Không tìm thấy tài khoản"}
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Họ tên</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Vai trò</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Ngày tạo</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((u) => (
                      <TableRow key={u.id} className={cn((!u.isActive || !u.isActivated) && "opacity-60 bg-muted/20")}>
                        <TableCell className="font-medium">
                          <span className="inline-flex items-center gap-2">
                            <span
                              aria-label={u.presence === "online" ? "Đang online" : u.presence === "offline" ? "Offline" : "Chưa có dữ liệu online"}
                              title={u.presence === "online" ? "Đang online" : u.presence === "offline" ? "Offline" : "Chưa có dữ liệu online"}
                              className={cn(
                                "h-2.5 w-2.5 shrink-0 rounded-full",
                                u.presence === "online" ? "bg-success" : u.presence === "offline" ? "bg-muted-foreground/40" : "border border-muted-foreground/40",
                              )}
                            />
                            {u.name}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground font-mono">{u.email}</TableCell>
                        <TableCell><Badge variant="outline" className={ROLE_BADGE[u.role]}>{ROLE_LABEL[u.role]}</Badge></TableCell>
                        <TableCell>
                          {!u.isActivated
                            ? <Badge variant="outline" className="bg-warning/15 text-warning border-warning/30 gap-1"><Clock3 className="h-3 w-3" />Chưa kích hoạt</Badge>
                            : u.isActive
                              ? <Badge variant="outline" className="bg-success/15 text-success border-success/30 gap-1"><LockKeyholeOpen className="h-3 w-3" />Hoạt động</Badge>
                              : <Badge variant="outline" className="bg-muted text-muted-foreground border-border gap-1"><LockKeyhole className="h-3 w-3" />Bị khóa</Badge>}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(u.createdAt)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            {!u.isActivated ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Xác nhận kích hoạt"
                                aria-label={`Xác nhận kích hoạt ${u.name}`}
                                onClick={() => open("activate", u)}
                                className="hover:bg-success/10 hover:text-success"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </Button>
                            ) : (
                              <Button variant="ghost" size="icon" title={u.isActive ? "Khóa" : "Mở khóa"}
                                onClick={() => open("toggle", u)}
                                className={cn(u.isActive ? "hover:text-warning hover:bg-warning/10" : "hover:text-success hover:bg-success/10")}>
                                {u.isActive ? <LockKeyhole className="h-4 w-4" /> : <LockKeyholeOpen className="h-4 w-4" />}
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" title="Chỉnh sửa" onClick={() => open("edit", u)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" title="Xóa" onClick={() => open("delete", u)}
                              className="hover:text-destructive hover:bg-destructive/10">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </AppShell>
      <Modal
        key={modalMode ? `${modalMode}-${selectedUser?.id ?? "new"}` : "closed"}
        mode={modalMode}
        user={selectedUser}
        onClose={closeModal}
      />
    </>
  );
}

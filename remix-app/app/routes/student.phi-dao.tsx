import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { AppShell } from "~/components/layout/app-shell";
import { requireRole } from "~/lib/session.server";

export function meta() {
  return [
    { title: "Phi Đao | Luyện gõ Pinyin" },
    { name: "description", content: "Luyện phản xạ nhận diện chữ Hán và gõ Pinyin." },
  ];
}

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["student"]);
  return { user };
}

export default function StudentPhiDaoRoute() {
  const { user } = useLoaderData<typeof loader>();

  return (
    <AppShell user={user} fullBleed showNotificationTrigger={false}>
      <div className="h-[calc(100dvh-4rem)] w-full overflow-hidden bg-[#080d19] lg:h-dvh">
        <iframe
          src="/phi-dao.html?embedded=student"
          title="Phi Đao – Luyện phản xạ nhận diện chữ Hán và gõ Pinyin"
          allow="autoplay"
          className="block h-full w-full border-0"
        />
      </div>
    </AppShell>
  );
}

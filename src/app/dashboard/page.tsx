import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { format, startOfDay } from "date-fns";
import { es } from "date-fns/locale";
import { verDia } from "@/servicios/dia";
import { DayView } from "@/components/DayView";
import { CalendarLink } from "@/components/CalendarLink";
import { HoyTabs } from "@/components/HoyTabs";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;

  const params = await searchParams;
  const dateParam = params.date;
  const viewParam =
    params.view === "actividad"
      ? "actividad"
      : params.view === "mediciones"
        ? "mediciones"
        : "comidas";
  const day = dateParam ? startOfDay(new Date(dateParam)) : new Date();
  const dateStr = format(day, "yyyy-MM-dd");

  const dia = await verDia(session.user.id, dateStr);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <h1 className="text-lg sm:text-xl font-semibold text-white tracking-tight truncate min-w-0">
          {dateParam ? format(day, "EEEE d MMMM yyyy", { locale: es }) : "Hoy"}
        </h1>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center min-w-0">
          <CalendarLink currentDate={dateStr} />
          <HoyTabs dateStr={dateStr} view={viewParam} />
        </div>
      </div>

      <DayView
        mode={viewParam}
        dateStr={dateStr}
        {...dia}
        userId={session.user.id}
      />
    </div>
  );
}

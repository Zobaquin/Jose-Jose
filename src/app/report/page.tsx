import { ReportForm } from "@/components/report-form";
import { initialBatteries, initialFarms } from "@/lib/data";

export default function ReportPage() {
  return (
    <div className="flex justify-center items-center min-h-screen bg-background">
      <ReportForm farms={initialFarms} batteries={initialBatteries} />
    </div>
  );
}

import { Construction } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ScheduledModulePageProps {
  title: string;
  ticket: string;
  description: string;
}

export default function ScheduledModulePage({
  title,
  ticket,
  description,
}: ScheduledModulePageProps) {
  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader className="flex flex-row items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Construction className="h-5 w-5" />
        </div>
        <div>
          <CardTitle>{title}</CardTitle>
          <p className="mt-1 text-xs font-medium text-muted-foreground">
            Jadwal Implementasi: {ticket}
          </p>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </CardContent>
    </Card>
  );
}

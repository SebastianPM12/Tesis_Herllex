import { Card, CardBody, CardHeader } from "../common/Card";

interface ChartPanelProps {
  title: string;
  description?: string;
  children: React.ReactNode;
}

export function ChartPanel({ title, description, children }: ChartPanelProps) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="h-72">{children}</CardBody>
    </Card>
  );
}


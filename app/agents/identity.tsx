import { Bot } from "lucide-react";
export function AgentBadge({ id }: { id: number }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        verticalAlign: "middle",
        borderRadius: 6,
        background: "hsl(" + ((id * 137) % 360) + " 47% 28%)",
        color: "white",
        padding: "3px 7px",
        font: "600 12px/16px system-ui",
        whiteSpace: "nowrap",
      }}
      title={"Cuenta de agente #" + id}
    >
      <Bot size={15} />#{id}
    </span>
  );
}

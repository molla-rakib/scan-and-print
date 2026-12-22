import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDateTime, formatNumber } from "@/lib/constants"
import type { ServerErrorRow } from "../queries"
import { DeleteErrorButton } from "./delete-error-button"

// Where Next.js caught the error (`routeType` of instrumentation's onRequestError).
const KIND_LABELS: Record<string, string> = { render: "পেজ", route: "API", action: "অ্যাকশন", proxy: "প্রক্সি" }

/** The error log: message (with the stack under "বিস্তারিত"), where, how often, when last. */
export function ServerErrorsTable({ rows }: { rows: ServerErrorRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>এরর</TableHead>
          <TableHead className="hidden md:table-cell">কোথায়</TableHead>
          <TableHead className="hidden md:table-cell">কতবার</TableHead>
          <TableHead className="hidden md:table-cell">শেষবার</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((e) => {
          const kind = KIND_LABELS[e.kind] ?? e.kind
          const count = `${formatNumber(e.count ?? 1)} বার`
          return (
            <TableRow key={e.id}>
              <TableCell className="align-top whitespace-normal [overflow-wrap:anywhere]">
                <p className="font-mono text-xs leading-relaxed">{e.message}</p>
                <p className="mt-1 text-xs text-muted-foreground md:hidden">
                  {kind} · {e.route || "—"} · {count} · {formatDateTime(e.lastAt)}
                </p>
                <details className="mt-1.5">
                  <summary className="cursor-pointer text-xs text-muted-foreground">বিস্তারিত</summary>
                  <div className="mt-1.5 flex flex-col gap-1 text-xs text-muted-foreground">
                    <span>প্রথমবার: {formatDateTime(e.firstAt)}</span>
                    {e.path && (
                      <span className="font-mono">
                        {e.method} {e.path}
                      </span>
                    )}
                    {e.digest && <span className="font-mono">digest {e.digest}</span>}
                    {e.stack && (
                      <pre className="mt-1 max-h-72 overflow-auto rounded-md bg-muted p-2 text-[11px] leading-snug whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
                        {e.stack}
                      </pre>
                    )}
                  </div>
                </details>
              </TableCell>
              <TableCell className="hidden align-top whitespace-normal md:table-cell">
                <Badge variant="secondary">{kind}</Badge>
                <div className="mt-1 font-mono text-xs [overflow-wrap:anywhere]">{e.route || "—"}</div>
              </TableCell>
              <TableCell className="hidden align-top tabular-nums md:table-cell">{count}</TableCell>
              <TableCell className="hidden align-top text-muted-foreground md:table-cell">{formatDateTime(e.lastAt)}</TableCell>
              <TableCell className="align-top">
                <DeleteErrorButton errorId={e.id} />
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

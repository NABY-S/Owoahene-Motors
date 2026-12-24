import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { carName, type Enquiry } from "./queries";
import { KINDS, formatAccra, type Kind } from "./schema";

export function EnquiryTable({ enquiries }: { enquiries: Enquiry[] }) {
  if (!enquiries.length) return <p className="text-muted">No enquiries.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            {["Received", "Customer", "Type", "Car", "Status"].map((h) => (
              <th key={h} className="p-2 font-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {enquiries.map((e) => (
            <tr key={e.id} className="border-t border-body/10">
              <td className="p-2 whitespace-nowrap">{formatAccra(e.created_at)}</td>
              <td className="p-2">
                <Link className="text-brand underline" href={`/admin/enquiries/${e.id}`}>
                  {e.customers.full_name}
                </Link>
              </td>
              <td className="p-2">{KINDS[e.enquiry_type as Kind] ?? e.enquiry_type}</td>
              <td className="p-2">{carName(e.vehicles)}</td>
              <td className="p-2">
                <StatusBadge value={e.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

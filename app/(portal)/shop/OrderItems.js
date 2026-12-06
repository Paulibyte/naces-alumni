import { money } from '@/lib/format';

export default function OrderItems({ o }) {
  return (
    <table>
      <tbody>
        {o.items.map((i) => (
          <tr key={i.id}>
            <td>{i.name}{i.option && <span className="muted"> ({i.option})</span>}</td>
            <td className="num">{i.qty} × {money(i.unit_price)}</td>
            <td className="num">{money(i.qty * i.unit_price)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr><td colSpan={2}>Total</td><td className="num">{money(o.total)}</td></tr></tfoot>
    </table>
  );
}

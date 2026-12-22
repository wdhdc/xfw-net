import { fmt, pctSigned } from '../game/format';
import { Sparkline, usePriceFlash } from './ui';

export default function StockCard({ stock, darkHorse, custom }) {
  const mult = stock.recentMultiplier || 1;
  const tone = mult > 1.0001 ? 'up' : mult < 0.9999 ? 'down' : 'flat';
  const isDark = darkHorse && (custom ? `custom_${stock.id}` === darkHorse.key : stock.key === darkHorse.key);
  const flash = usePriceFlash(stock.price);

  return (
    <tr className={`${flash} ${stock.sealed ? 'is-sealed' : ''}`}>
      <td className="q-code">{custom ? `CS${stock.id}` : `${stock.key}股`}</td>
      <td className="q-name">
        <span className="q-name-main">
          {stock.name}
          {isDark && <span className="tag gold">黑马</span>}
          {custom && <span className="tag">自建</span>}
          {stock.sealed && <span className="tag down">冻结</span>}
        </span>
        <span className="q-sub">
          {custom
            ? `风险 ${stock.riskLevel || '中'} · 波动 ${stock.volPercent || 10}%`
            : `波动 ${Math.round((stock.volatility || 0) * 100)}%`}
        </span>
      </td>
      <td className="q-price">{fmt(stock.price)}</td>
      <td className={`q-pct ${tone}`}>{pctSigned(mult)}</td>
      <td className="q-spark">
        <Sparkline data={stock.history || []} tone={tone} />
      </td>
    </tr>
  );
}

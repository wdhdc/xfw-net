export default function HomeScreen({ hasSave, onStart, onLoad, onOnline }) {
  return (
    <div className="home">
      <div className="home-grid">
        <section className="home-lead">
          <span className="kicker reveal" style={{ '--i': 0 }}>股票投资游戏 · 1–4 人 · 60 轮</span>
          <h1 className="reveal" style={{ '--i': 1 }}>
            小富翁
            <em>股票投资游戏</em>
          </h1>
          <p className="home-desc reveal" style={{ '--i': 2 }}>
            几个人，六十轮，一条一直在变的行情。买卖股票、创办自己的公司、押注下一轮涨跌，
            收盘时看谁的资产还在榜上。输赢都在本机，不上传，也不联网。
          </p>

          <div className="home-actions reveal" style={{ '--i': 3 }}>
            <button className="btn btn-primary btn-lg" onClick={onStart}>开始新的一局</button>
            {hasSave && <button className="btn btn-tinted btn-lg" onClick={onLoad}>继续游戏</button>}
            <button className="btn btn-plain btn-lg" onClick={onOnline}>联机对战</button>
          </div>

          <div className="home-meta reveal" style={{ '--i': 4 }}>
            <span>版本 11.1</span>
            <span className="dot-sep" />
            <span>所有难度均为神经网络 AI</span>
            <span className="dot-sep" />
            <span>存档保存在浏览器</span>
          </div>
        </section>

        <aside className="home-preview reveal" style={{ '--i': 5 }} aria-hidden="true">
          <div className="preview-top">
            <div>
              <span className="preview-label">示例持仓</span>
              <span className="preview-total">¥ 12,480</span>
            </div>
            <span className="preview-delta">+4.8%</span>
          </div>

          <svg className="preview-chart" viewBox="0 0 320 110" preserveAspectRatio="none">
            <path className="preview-area" d="M0 82 C24 78 38 66 58 70 S92 52 112 58 S148 40 174 46 S206 30 232 34 S268 18 296 22 L320 16 L320 110 L0 110 Z" />
            <path className="preview-line" d="M0 82 C24 78 38 66 58 70 S92 52 112 58 S148 40 174 46 S206 30 232 34 S268 18 296 22 L320 16" />
            <circle className="preview-dot" cx="316" cy="16" r="3.5" />
          </svg>

          <div className="preview-list">
            <div className="preview-stock">
              <span className="preview-symbol s1">A</span>
              <span className="preview-name">A股<small>稳健</small></span>
              <span className="preview-price">108.20</span>
              <span className="preview-pct up">+2.1%</span>
            </div>
            <div className="preview-stock">
              <span className="preview-symbol s2">B</span>
              <span className="preview-name">B股<small>活跃</small></span>
              <span className="preview-price">96.40</span>
              <span className="preview-pct down">−1.4%</span>
            </div>
            <div className="preview-stock">
              <span className="preview-symbol s3">C</span>
              <span className="preview-name">C股<small>高波动</small></span>
              <span className="preview-price">124.80</span>
              <span className="preview-pct up">+5.6%</span>
            </div>
            <div className="preview-stock">
              <span className="preview-symbol s4">D</span>
              <span className="preview-name">D股<small>低波动</small></span>
              <span className="preview-price">101.05</span>
              <span className="preview-pct flat">+0.3%</span>
            </div>
          </div>

          <div className="preview-foot">
            <span className="preview-dot-live" />
            示例行情 · 实际走势每局随机生成
          </div>
        </aside>
      </div>

      <footer className="home-footer">
        <span>小富翁 11.1 · React 版</span>
        <span>游戏内数据均为虚构，不构成投资建议</span>
      </footer>
    </div>
  );
}
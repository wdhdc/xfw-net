export default function HomeScreen({ hasSave, onStart, onLoad, onOnline }) {
  return (
    <div className="home">
      <div className="home-grid">
        <section className="home-lead">
          <div className="kicker reveal" style={{ '--i': 0 }}>单机 · 离线 · 最多 4 人</div>
          <h1 className="reveal" style={{ '--i': 1 }}>
            小富翁
            <em>股票投资游戏</em>
          </h1>
          <p className="home-desc reveal" style={{ '--i': 2 }}>
            几个人，六十轮，一条一直在变的行情。买卖股票、创办自己的公司、押注下一轮涨跌，
            收盘时看谁的资产还在榜上。输赢都在本机，不上传，也不联网。
          </p>

          <div className="home-actions reveal" style={{ '--i': 3 }}>
            <button className="btn btn-primary btn-lg" onClick={onStart}>
              开始新的一局
              <span className="btn-arrow">→</span>
            </button>
            {hasSave && (
              <button className="btn btn-lg" onClick={onLoad}>
                接着上次玩
              </button>
            )}
          </div>

          <div className="home-meta reveal" style={{ '--i': 4 }}>
            <span>v11.0</span>
            <span className="dot-sep" />
            <span>场内 AI 神经网络</span>
            <span className="dot-sep" />
            <span>存档保存在浏览器</span>
          </div>
        </section>

        <aside className="home-side reveal" style={{ '--i': 5 }}>
          <div className="index-list">
            <button className="index-row" onClick={onStart}>
              <span className="index-no">01</span>
              <span className="index-main">
                <b>单机对局</b>
                <span>选人数、轮数、AI 难度，然后开盘</span>
              </span>
              <span className="index-arrow">→</span>
            </button>

            <button className="index-row" onClick={onLoad} disabled={!hasSave}>
              <span className="index-no">02</span>
              <span className="index-main">
                <b>继续游戏</b>
                <span>{hasSave ? '读取上一次的存档，从当前轮接着走' : '还没有存档'}</span>
              </span>
              <span className="index-arrow">→</span>
            </button>

            <button className="index-row" onClick={onOnline}>
              <span className="index-no">03</span>
              <span className="index-main">
                <b>联机对战</b>
                <span>房主权威开局，1 到 4 人同房，空位可由 AI 补位</span>
              </span>
              <span className="index-arrow">→</span>
            </button>
          </div>

          <p className="home-note">
            没有账号，没有服务器。清掉浏览器缓存，存档也就没了。
          </p>
        </aside>
      </div>

      <footer className="home-footer">
        <span>小富翁 v11.0 · React + MDUI</span>
        <span>游戏内数据均为虚构，不构成投资建议</span>
      </footer>
    </div>
  );
}

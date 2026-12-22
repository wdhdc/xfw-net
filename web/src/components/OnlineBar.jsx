import { Online, useOnline } from '../net';
import '../styles/online.css';

export default function OnlineBar({ onExit }) {
  const online = useOnline();

  function exit() {
    if (typeof onExit === 'function') onExit();
    else Online.leave();
  }

  if (online.status === 'reconnecting') {
    return (
      <div className="online-bar reconnecting" role="status">
        <span className="ob-dot" />
        <span className="ob-msg">正在重连，稍候片刻</span>
      </div>
    );
  }

  if (online.status === 'error' && online.error) {
    return (
      <div className="online-bar error" role="alert">
        <span className="ob-msg">{online.error.message}</span>
        <button className="ob-btn" onClick={exit}>返回大厅</button>
      </div>
    );
  }

  if (online.actionError) {
    return (
      <div className="online-bar action" role="status">
        <span className="ob-msg">{online.actionError}</span>
      </div>
    );
  }

  return null;
}

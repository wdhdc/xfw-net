import { useSyncExternalStore } from 'react';

export const XFW = window.XFW;

function emptySnapshot() {
  return {
    version: '11.2',
    round: 1,
    totalRounds: 60,
    bankAssets: 0,
    gameActive: false,
    inGame: false,
    decisionState: 'idle',
    decidingPlayerId: null,
    marketSentiment: 0.5,
    stocks: [],
    customStocks: [],
    players: [],
    logs: [],
    banners: [],
    pendingInfo: null,
    pendingConfirm: null,
    pendingEvent: null,
    hasSave: false,
    lotteryTypes: [],
    achievementDefs: {},
    predictions: {},
    roundHistory: [],
    assetsHistory: [],
    currentDarkHorse: null,
    sealedStocks: {},
    allDone: false
  };
}

let cached = null;

function build() {
  cached = XFW ? XFW.getSnapshot() : emptySnapshot();
  return cached;
}

export function getSnapshot() {
  if (cached === null) return build();
  return cached;
}

export function subscribe(cb) {
  if (!XFW) return () => {};
  return XFW.subscribe(() => {
    build();
    cb();
  });
}

export function useGame() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

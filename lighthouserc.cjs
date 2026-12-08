module.exports = {
  ci: {
    collect: {
      url: ['http://127.0.0.1:3102/', 'http://127.0.0.1:3102/search?source=demo&destination=Colombo&sport=futsal'],
      startServerCommand: 'pnpm start --hostname 127.0.0.1 --port 3102',
      startServerReadyPattern: 'Ready in',
      numberOfRuns: 3,
      settings: {
        onlyCategories: ['performance'],
        formFactor: 'mobile',
        screenEmulation: { mobile: true, width: 360, height: 800, deviceScaleFactor: 2, disabled: false },
        throttlingMethod: 'simulate',
        throttling: { rttMs: 150, throughputKbps: 1638.4, cpuSlowdownMultiplier: 4 },
        chromeFlags: '--headless --no-sandbox --disable-dev-shm-usage',
      },
    },
  },
};

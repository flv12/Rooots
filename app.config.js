// APP_VARIANT=dev builds a separate "Rooots Dev" app (own package, own data) that installs
// next to the prod app instead of updating it. Without it, app.json is used as is.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'dev') return config;
  return {
    ...config,
    name: 'Rooots Dev',
    scheme: 'rooots-dev',
    android: { ...config.android, package: 'com.rooots.dev' },
  };
};

const DEFAULT_DEVELOPMENT_ORIGINS = Object.freeze([
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "app://gesturelink",
]);

const normalizeOrigin = (value) => {
  const configuredOrigin = value.trim().replace(/\/+$/, "");
  if (configuredOrigin === "app://gesturelink") {
    return configuredOrigin;
  }

  const origin = /^[A-Za-z][A-Za-z\d+.-]*:\/\//.test(configuredOrigin)
    ? configuredOrigin
    : `https://${configuredOrigin}`;

  let parsed;
  try {
    parsed = new URL(origin);
  } catch (error) {
    throw new Error(`Invalid CLIENT_URL origin "${value}".`, {
      cause: error,
    });
  }

  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.origin !== origin
  ) {
    throw new Error(
      `CLIENT_URL entries must be HTTP(S) origins or app://gesturelink: "${value}".`
    );
  }

  return origin;
};

const parseClientOrigins = (
  value = process.env.CLIENT_URL,
  environment = process.env.NODE_ENV
) => {
  if (typeof value !== "string" || !value.trim()) {
    if (environment === "production") {
      throw new Error("CLIENT_URL must be set in production.");
    }
    return [...DEFAULT_DEVELOPMENT_ORIGINS];
  }

  const origins = [...new Set(
    value
      .split(",")
      .map(normalizeOrigin)
  )];

  if (environment !== "production") {
    return [...new Set([...DEFAULT_DEVELOPMENT_ORIGINS, ...origins])];
  }

  const productionOrigins = [...new Set([
    ...origins,
    "app://gesturelink",
  ])];
  const insecureOrigin = productionOrigins.find(
    (origin) => origin !== "app://gesturelink" &&
      !origin.startsWith("https://")
  );
  if (insecureOrigin) {
    throw new Error(
      `Production CLIENT_URL must use HTTPS: "${insecureOrigin}".`
    );
  }
  return productionOrigins;
};

const createCorsOrigin = (allowedOrigins) => (origin, callback) => {
  callback(null, !origin || allowedOrigins.includes(origin));
};

module.exports = {
  createCorsOrigin,
  parseClientOrigins,
};

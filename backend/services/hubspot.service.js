import request from "request-promise-native";
import NodeCache from "node-cache";

const accessTokenCache = new NodeCache({ deleteOnExpire: true });
const refreshTokenStore = {};

export const exchangeForTokens = async (userId, exchangeProof) => {
  try {
    const responseBody = await request.post(
      "https://api.hubapi.com/oauth/v1/token",
      {
        form: exchangeProof,
      }
    );

    const tokens = JSON.parse(responseBody);
    refreshTokenStore[userId] = tokens.refresh_token;
    accessTokenCache.set(
      userId,
      tokens.access_token,
      Math.round(tokens.expires_in * 0.75)
    );

    console.log("Access token: ", tokens.access_token);
    return tokens.access_token;
  } catch (e) {
    console.error("Error exchanging token:", e.message);
    return JSON.parse(e.response.body);
  }
};

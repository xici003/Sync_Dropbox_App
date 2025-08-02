import "dotenv/config";
import axios from "axios";
import User from "../models/userModel.js";
import Hubspot from "../models/hubspotModel.js";

const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;
const REDIRECT_URI = process.env.REDIRECT_URI;

if (!process.env.CLIENT_ID || !process.env.CLIENT_SECRET) {
  throw new Error("Missing CLIENT_ID or CLIENT_SECRET environment variable.");
}

const buildAuthUrl = () => {
  return "https://app-na2.hubspot.com/oauth/authorize?client_id=75555e00-32c6-4edf-ad8a-6c58fa05ed86&redirect_uri=http://localhost:3000/oauth-callback&scope=crm.objects.contacts.write%20crm.objects.contacts.read";
};

export const install = (req, res) => {
  const authUrl = buildAuthUrl();
  res.redirect(authUrl);
};

export const oauthCallback = async (req, res) => {
  const { code } = req.query;
  const userId = req.id;

  if (!code) {
    return res.status(400).send("Missing code in callback.");
  }

  try {
    const tokenRes = await axios.post(
      "https://api.hubapi.com/oauth/v1/token",
      new URLSearchParams({
        grant_type: "authorization_code",
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        code: code,
      }),
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );
    const { access_token, refresh_token, expires_in } = tokenRes.data;

    const meRes = await axios.get("https://api.hubapi.com/integrations/v1/me", {
      headers: {
        Authorization: `Bearer ${access_token}`,
      },
    });
    const hubspot = await Hubspot.create({
      account_type: meRes.account_type,
      access_token,
      refresh_token,
    });

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).send("User not found");
    }

    user.hubspot = hubspot._id;
    await user.save();

    res.redirect("/dropbox/auth");
  } catch (error) {
    console.error(
      "HubSpot OAuth error:",
      error.response?.data || error.message
    );
    res.redirect(`/error?msg=HubSpot OAuth failed`);
  }
};

export const refreshAccessToken = async (hubspot) => {
  try {
    const params = new URLSearchParams();
    params.append("grant_type", "refresh_token");
    params.append("client_id", CLIENT_ID);
    params.append("client_secret", CLIENT_SECRET);
    params.append("refresh_token", hubspot.refresh_token);

    const tokenRes = await axios.post(
      "https://api.hubapi.com/oauth/v1/token",
      params.toString(),
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      }
    );

    const { access_token, refresh_token, expires_in } = tokenRes.data;

    hubspot.access_token = access_token;
    if (refresh_token) {
      hubspot.refresh_token = refresh_token;
    }
    await hubspot.save();

    return access_token;
  } catch (error) {
    console.error(
      "Failed to refresh HubSpot access token:",
      error.response?.data || error.message
    );
    throw error;
  }
};

export const getContactDetails = async (req, res) => {
  const { contactId } = req.params;
  const userId = req.id;

  if (!contactId) {
    return res.status(400).json({ error: "Missing contactId parameter." });
  }

  try {
    const user = await User.findById(userId).populate("hubspot");
    if (!user || !user.hubspot || !user.hubspot.access_token) {
      return res.status(401).json({ error: "HubSpot account not connected." });
    }

    let accessToken = user.hubspot.access_token;

    try {
      // Call API with current access token
      const response = await axios.get(
        `https://api.hubapi.com/crm/v3/objects/contacts/${contactId}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
        }
      );

      return res.status(200).json({
        success: true,
        data: response.data,
      });
    } catch (err) {
      // if token expired
      if (
        err.response?.data?.category === "EXPIRED_AUTHENTICATION" ||
        err.response?.status === 401
      ) {
        // refresh token
        accessToken = await refreshAccessToken(user.hubspot);

        // Call API with new access token
        const response = await axios.get(
          `https://api.hubapi.com/crm/v3/objects/contacts/${contactId}`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
          }
        );

        return res.status(200).json({
          success: true,
          data: response.data,
        });
      }

      throw err;
    }
  } catch (err) {
    console.error(
      "Error fetching HubSpot contact:",
      err.response?.data || err.message
    );
    return res.status(500).json({
      error: "Failed to fetch contact from HubSpot.",
      details: err.response?.data || err.message,
    });
  }
};

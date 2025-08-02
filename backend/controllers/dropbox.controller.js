import "dotenv/config";
import axios from "axios";
import formidable from "formidable";
import fs from "fs";
import User from "../models/userModel.js";
import Hubspot from "../models/hubspotModel.js";
import Dropbox from "../models/dropboxModel.js";

const APP_KEY = process.env.APP_KEY;
const APP_SECRET = process.env.APP_SECRET;
const APP_REDIRECT_URI = process.env.APP_REDIRECT_URI;

let APP_SCOPES =
  "account_info.read account_info.write files.content.write files.content.read sharing.read sharing.write";
if (process.env.APP_SCOPES) {
  APP_SCOPES = process.env.APP_SCOPES.split(/[,| ]+/)
    .filter(Boolean)
    .join(" ");
}
const builURL = () => {
  return (
    `https://www.dropbox.com/oauth2/authorize` +
    `?client_id=${APP_KEY}` +
    `&redirect_uri=${APP_REDIRECT_URI}&response_type=code&token_access_type=offline` +
    `&scope=${encodeURIComponent(APP_SCOPES)}` +
    `&force_reapprove=true`
  );
};

export const connectDropbox = (req, res) => {
  const authUrl = builURL();
  res.redirect(authUrl);
};

export const dropboxCallback = async (req, res) => {
  const { code } = req.query;
  if (!code) {
    return res.status(400).send("Missing code from Dropbox");
  }

  const userId = req.id;
  const user = await User.findById(userId);
  if (!user) {
    return res.status(404).send("User not found");
  }

  try {
    const response = await axios.post(
      "https://api.dropbox.com/oauth2/token",
      new URLSearchParams({
        code,
        grant_type: "authorization_code",
        client_id: APP_KEY,
        client_secret: APP_SECRET,
        redirect_uri: APP_REDIRECT_URI,
      }),
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      }
    );

    const { access_token, refresh_token } = response.data;

    const dropboxDoc = await Dropbox.create({
      access_token,
      refresh_token,
    });

    const hubspot = await Hubspot.findById(user.hubspot);
    if (!hubspot) {
      return res.status(404).json({ message: "Hubspot info not found" });
    }
    hubspot.dropbox = dropboxDoc._id;
    await hubspot.save();

    res.redirect("https://my-app-657f97.netlify.app");
  } catch (err) {
    console.error("Error exchanging code:", err.response?.data || err.message);
    res.status(500).json({
      success: false,
      message: "Internal server error from dropboxCallback",
    });
  }
};

export const refreshDropboxAccessToken = async (refreshToken) => {
  const params = new URLSearchParams();
  params.append("grant_type", "refresh_token");
  params.append("refresh_token", refreshToken);
  params.append("client_id", process.env.APP_KEY);
  params.append("client_secret", process.env.APP_SECRET);

  const response = await axios.post(
    "https://api.dropboxapi.com/oauth2/token",
    params
  );
  return response.data.access_token;
};

export const listFolder = async (req, res) => {
  const userId = req.id;
  const { path } = req.body;
  const dropbox = await getDropboxFromUser(userId);

  try {
    const result = await callDropboxListAPI(dropbox.access_token, path);
    return res.json({ message: "Success", data: result.data });
  } catch (err) {
    const summary = err.response?.data?.error_summary;

    if (summary?.includes("expired_access_token") && dropbox.access_token) {
      try {
        const newToken = await refreshDropboxAccessToken(dropbox.refresh_token);
        dropbox.access_token = newToken;
        await dropbox.save();

        const result = await callDropboxListAPI(newToken, path);
        return res.json({ message: "Success (refreshed)", data: result.data });
      } catch (refreshErr) {
        return res
          .status(401)
          .json({ message: "Refresh failed", error: refreshErr.message });
      }
    }

    return res.status(500).json({
      message: "Failed to list folder",
      error: summary || err.message,
    });
  }
};

const callDropboxListAPI = (accessToken, path) => {
  return axios.post(
    "https://api.dropboxapi.com/2/files/list_folder",
    { path: `/${path}`, recursive: true },
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    }
  );
};
export const createFolder = async (req, res) => {
  const { path } = req.body;
  const userId = req.id;
  const dropbox = await getDropboxFromUser(userId);
  if (!path) {
    return res.status(400).json({ message: "Missing folder path" });
  }

  try {
    const response = await axios.post(
      "https://api.dropboxapi.com/2/files/create_folder_v2",
      {
        path,
        autorename: false,
      },
      {
        headers: {
          Authorization: `Bearer ${dropbox.access_token}`,
          "Content-Type": "application/json",
        },
      }
    );

    return res.status(200).json({
      message: "Folder created successfully",
      data: response.data,
    });
  } catch (error) {
    if (error.response?.data?.error?.path?.[".tag"] === "conflict") {
      return res.status(409).json({
        message: "Folder already exists",
      });
    }

    const errMsg = error.response?.data?.error_summary || error.message;
    return res.status(500).json({
      message: "Failed to create folder",
      error: errMsg,
    });
  }
};

export const uploadFile = async (req, res) => {
  const userId = req.id;
  const dropbox = await getDropboxFromUser(userId);

  const form = formidable({ multiples: false });

  form.parse(req, async (err, fields, files) => {
    if (err) {
      console.error("Form parse error:", err);
      return res.status(500).json({ message: "Form parsing failed" });
    }

    const path = fields.path?.[0];
    const file = files.file?.[0];

    if (!path || !file) {
      return res.status(400).json({ message: "Missing file or path" });
    }

    try {
      const fileContent = fs.readFileSync(file.filepath);

      await axios.post(
        "https://content.dropboxapi.com/2/files/upload",
        fileContent,
        {
          headers: {
            Authorization: `Bearer ${dropbox.access_token}`,
            "Content-Type": "application/octet-stream",
            "Dropbox-API-Arg": JSON.stringify({
              path,
              mode: "add",
              autorename: true,
              mute: false,
              strict_conflict: false,
            }),
          },
        }
      );

      res.status(200).json({ message: "File uploaded successfully" });
    } catch (uploadErr) {
      console.error(
        "Upload to Dropbox failed:",
        uploadErr.response?.data || uploadErr.message
      );
      res.status(500).json({
        message: "Upload to Dropbox failed",
        error: uploadErr.response?.data?.error_summary || uploadErr.message,
      });
    }
  });
};

export const deleteFile = async (req, res) => {
  const userId = req.id;
  const dropbox = await getDropboxFromUser(userId);

  const { path } = req.body;

  try {
    await axios.post(
      "https://api.dropboxapi.com/2/files/delete_v2",
      { path },
      {
        headers: {
          Authorization: `Bearer ${dropbox.access_token}`,
          "Content-Type": "application/json",
        },
      }
    );
    res.json({ message: "Item deleted successfully" });
  } catch (err) {
    res.status(500).json({
      message: "Delete failed",
      error: err.response?.data || err.message,
    });
  }
};

export const renameFile = async (req, res) => {
  const userId = req.id;
  const dropbox = await getDropboxFromUser(userId);

  const { from_path, to_path } = req.body;

  if (!from_path || !to_path) {
    return res.status(400).json({ message: "Missing from_path or to_path" });
  }

  try {
    const response = await axios.post(
      "https://api.dropboxapi.com/2/files/move_v2",
      {
        from_path,
        to_path,
        autorename: false,
      },
      {
        headers: {
          Authorization: `Bearer ${dropbox.access_token}`,
          "Content-Type": "application/json",
        },
      }
    );

    res.json({ message: "Renamed successfully", data: response.data });
  } catch (err) {
    res.status(500).json({
      message: "Rename failed",
      error: err.response?.data || err.message,
    });
  }
};
export const shareLink = async (req, res) => {
  const userId = req.id;
  const { path } = req.body;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const dropbox = await getDropboxFromUser(userId);

    const check = await axios.post(
      "https://api.dropboxapi.com/2/sharing/list_shared_links",
      { path, direct_only: true },
      {
        headers: {
          Authorization: `Bearer ${dropbox.access_token}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (check.data.links.length > 0) {
      return res.json({ url: check.data.links[0].url });
    }

    // Create new shared link if don't have link already
    const created = await axios.post(
      "https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings",
      { path },
      {
        headers: {
          Authorization: `Bearer ${dropbox.access_token}`,
          "Content-Type": "application/json",
        },
      }
    );

    return res.json({ url: created.data.url });
  } catch (error) {
    console.error("Error sharing file:", error.response?.data || error.message);
    return res.status(500).json({
      message: "Failed to get or create share link",
      error: error.response?.data || error.message,
    });
  }
};

export const getDropboxFromUser = async (userId) => {
  if (!userId) throw new Error("Missing user ID");

  const user = await User.findById(userId)
    .populate({
      path: "hubspot",
      populate: {
        path: "dropbox",
      },
    })
    .select("-password");

  if (!user) throw new Error("Unauthorized");

  const dropbox = user.hubspot?.dropbox;
  if (!dropbox) throw new Error("Dropbox not found");

  return dropbox;
};

export const addPeopleToSharedFile = async (req, res) => {
  const userId = req.id;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const dropbox = await getDropboxFromUser(userId);
    const { email, sharedFolderId, accessLevel, message } = req.body;

    if (!email || !sharedFolderId || !accessLevel) {
      return res
        .status(400)
        .json({ message: "Missing email, sharedFolderId or accessLevel" });
    }

    const response = await axios.post(
      "https://api.dropboxapi.com/2/sharing/add_file_member",
      {
        file: sharedFolderId,
        access_level: accessLevel,
        custom_message: message,
        members: [
          {
            ".tag": "email",
            email: email,
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${dropbox.access_token}`,
          "Content-Type": "application/json",
        },
      }
    );
    return res.status(200).json({
      success: true,
      message: "Added people to shared folder successfully",
      data: response.data,
    });
  } catch (error) {
    console.error(
      "Error add people to shared folder:",
      error.response?.data || error.message
    );
    return res.status(500).json({
      message: "Failed to add people to shared folder",
      error: error.response?.data || error.message,
    });
  }
};

export const getFilePreview = async (req, res) => {
  const { path } = req.body;

  const userId = req.id;
  if (!userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const dropbox = await getDropboxFromUser(userId);
    const response = await axios.post(
      "https://api.dropboxapi.com/2/files/get_temporary_link",
      { path },
      {
        headers: {
          Authorization: `Bearer ${dropbox.access_token}`,
          "Content-Type": "application/json",
        },
      }
    );
    res.status(200).json({ success: true, data: response.data });
  } catch (error) {
    const message =
      error?.response?.data?.error_summary ||
      error.message ||
      "Error getting file preview";

    res.status(error?.response?.status || 500).json({
      error: message,
    });
  }
};

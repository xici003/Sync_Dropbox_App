import mongoose from "mongoose";

const dropboxSchema = new mongoose.Schema(
  {
    email: String,
    account_type: String,
    access_token: String,
    refresh_token: String,
    storage: { type: mongoose.Schema.Types.ObjectId, ref: "Storage" },
  },
  { timestamps: true }
);

const Dropbox = mongoose.model("Dropbox", dropboxSchema);
export default Dropbox;

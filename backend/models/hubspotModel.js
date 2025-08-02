import mongoose from "mongoose";

const hubspotSchema = new mongoose.Schema(
  {
    email: String,
    account_type: String,
    access_token: String,
    refresh_token: String,
    dropbox: { type: mongoose.Schema.Types.ObjectId, ref: "Dropbox" },
  },
  { timestamps: true }
);

const Hubspot = mongoose.model("Hubspot", hubspotSchema);
export default Hubspot;

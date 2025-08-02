import mongoose from "mongoose";

const storageSchema = new mongoose.Schema(
  {
    object: { type: String },
    object_id: { type: String },
    type: { type: String, enum: ["file", "folder"], required: true },
    folder_id: { type: mongoose.Schema.Types.ObjectId, ref: "Storage" }, // parent folder
  },
  { timestamps: true }
);

const Storage = mongoose.model("Storage", storageSchema);
export default Storage;

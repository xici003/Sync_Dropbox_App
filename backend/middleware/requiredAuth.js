import jwt from "jsonwebtoken";
import User from "../models/userModel.js";

export const requireAuthWithRedirect = (returnPath = "/") => {
  return async (req, res, next) => {
    try {
      const token = req.cookies.token;
      if (!token) {
        const returnTo = encodeURIComponent("/install");
        return res.redirect(
          `https://my-app-657f97.netlify.app/signup?returnTo=${returnTo}`
        );
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.userId).select("-password");
      if (!user) {
        const encoded = encodeURIComponent(returnPath);
        return res.redirect(
          `https://my-app-657f97.netlify.app/signup?returnTo=${encoded}`
        );
      }

      req.id = user._id;
      req.user = user;
      next();
    } catch (error) {
      console.log("Error from requiredAuth middleware: ", error);
    }
  };
};

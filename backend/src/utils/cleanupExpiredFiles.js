
const cron = require("node-cron");
const File = require("../models/File");
const imagekit = require("../config/imagekit");

let cleanupRunning = false;

const cleanupExpiredFiles = async () => {
  if (cleanupRunning) return;

  cleanupRunning = true;

  try {
    const expiredFiles = await File.find({
      expiresAt: { $lte: new Date() },
    })
      .sort({ expiresAt: 1 })
      .limit(100);

    for (const file of expiredFiles) {
      try {
        // Delete the actual asset from ImageKit first.
        await imagekit.files.delete(file.imageKitFileId);

        // Remove metadata only after ImageKit deletion succeeds.
        await File.deleteOne({ _id: file._id });

        console.log(
          `Deleted expired file: ${file.originalName}`
        );
      } catch (error) {
        // Keep the MongoDB record so a later run can retry.
        console.error(
          `Cleanup failed for ${file.originalName}:`,
          error.message
        );
      }
    }
  } catch (error) {
    console.error("Expired-file cleanup failed:", error.message);
  } finally {
    cleanupRunning = false;
  }
};

const startExpiredFileCleanup = () => {
  // Check once immediately when the application starts.
  cleanupExpiredFiles();

  // Then check every minute.
  const cleanupTask = cron.schedule("* * * * *", cleanupExpiredFiles);

  console.log("Expired-file cleanup scheduler started.");
  return cleanupTask;
};

module.exports = { startExpiredFileCleanup };

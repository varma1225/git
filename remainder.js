const moment = require('moment-timezone');
const cron = require('node-cron');
const { MongoClient, ObjectId } = require('mongodb');
const twilio = require('twilio');
require('dotenv').config();

const {
  TWILIO_SID,
  TWILIO_AUTH_TOKEN,
  TWILIO_NUMBER,
  MONGO_URL,
  DB_NAME = 'hospital_bot'
} = process.env;

const clientTwilio = twilio(TWILIO_SID, TWILIO_AUTH_TOKEN);
let db;

// Connect to MongoDB
MongoClient.connect(MONGO_URL)
  .then(client => {
    db = client.db(DB_NAME);
    console.log(`✅ Connected to MongoDB: ${DB_NAME}`);
  })
  .catch(err => {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  });

// Cron: every minute
cron.schedule('* * * * *', async () => {
  if (!db) return;

  const now = moment().tz('Asia/Kolkata');
  console.log(`🔁 Cron check: ${now.format("DD-MM-YYYY hh:mm A")}`);

  const appointments = await db.collection('appointments').find({
    reminder_sent: { $ne: true }
  }).toArray();

  for (const appt of appointments) {
    const datetimeStr = `${appt.date} ${appt.time}`; // e.g., "2025-07-30 6:00 PM"
    const apptMoment = moment.tz(datetimeStr, "DD-MM-YYYY h:mm A", "Asia/Kolkata");
    const diffMins = apptMoment.diff(now, 'minutes');

    console.log(`[🔍 Check] ${appt.phone} | Booking: ${apptMoment.format("DD-MM-YYYY hh:mm A")} | Diff: ${diffMins} mins`);

    if (diffMins <= 60 && diffMins <= 1441) {
      const msg = `🩺 Reminder: Hello ${appt.name}, your appointment for *${appt.category}* is scheduled on *${appt.date} at ${appt.time}* \nPlease be available.`;

      try {
        await clientTwilio.messages.create({
          body: msg,
          from: TWILIO_NUMBER,
          to: appt.phone
        });

        await db.collection('appointments').updateOne(
          { _id: new ObjectId(appt._id) },
          { $set: { reminder_sent: true, reminder_sent_at: new Date() } }
        );

        console.log(`✅ Reminder sent to ${appt.phone}`);
      } catch (err) {
        console.error(`❌ Failed to send to ${appt.phone}:`, err.message);
      }
    }
  }
});

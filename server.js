require("dotenv").config();
const express = require("express");
const axios = require("axios");
const mongoose = require("mongoose");

const app = express();
app.use(express.json());

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"));

app.listen(process.env.PORT, () => {
  console.log("Server Running");
});

const Appointment = mongoose.model("Appointment", {
  name: String,
  phone: String,
  date: String,
  time: String,
  status: String,
});

async function sendMessage(to, text) {
  await axios.post(
    `https://graph.facebook.com/v18.0/${process.env.PHONE_NUMBER_ID}/messages`,
    {
      messaging_product: "whatsapp",
      to: to,
      text: { body: text },
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
        "Content-Type": "application/json",
      },
    },
  );
}
let session = {};
app.get("/webhook", (req, res) => {
  let mode = req.query["hub.mode"];
  let token = req.query["hub.verify_token"];
  let challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === process.env.VERIFY_TOKEN) {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

app.post("/webhook", async (req, res) => {
  let msg = req.body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];

  if (!msg) return res.sendStatus(200);

  let from = msg.from;
  let text = msg.text.body.toLowerCase();

  if (!session[from]) {
    session[from] = { step: "menu" };
  }

  if (text === "hi") {
    await sendMessage(
      from,
      `Welcome to Rohan Dental 🦷

1 Book Appointment
2 Dentist Availability
3 Treatments
4 Emergency
5 Talk to Receptionist`,
    );

    session[from].step = "menu";
  } else if (text === "1") {
    await sendMessage(from, "Enter your Name");
    session[from].step = "name";
  } else if (session[from].step === "name") {
    session[from].name = text;
    await sendMessage(from, "Enter Date (DD/MM/YYYY)");
    session[from].step = "date";
  } else if (session[from].step === "date") {
    session[from].date = text;
    await sendMessage(from, "Enter Time (10AM / 1PM / 5PM)");
    session[from].step = "time";
  } else if (session[from].step === "time") {
    session[from].time = text;

    await Appointment.create({
      name: session[from].name,
      phone: from,
      date: session[from].date,
      time: session[from].time,
      status: "pending",
    });

    await sendMessage(
      from,
      `Appointment Booked!

Name:${session[from].name}
Date:${session[from].date}
Time:${session[from].time}

Reply PAY to confirm booking`,
    );

    await sendMessage(
      process.env.ADMIN_PHONE,
      `New Appointment

${session[from].name}
${session[from].date}
${session[from].time}
Phone:${from}`,
    );

    session[from].step = "menu";
  }

  res.sendStatus(200);
});


import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";

import {
  initializeAppCheck,
  ReCaptchaV3Provider
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app-check.js";

import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

import {
  getStorage,
  ref,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-storage.js";

import {
  firebaseConfig,
  APP_CHECK_SITE_KEY
} from "./firebase-config.js";


/* =====================================================
   FIREBASE
===================================================== */

const app = initializeApp(firebaseConfig);

if (
  APP_CHECK_SITE_KEY &&
  !APP_CHECK_SITE_KEY.startsWith("PASTE_")
) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(APP_CHECK_SITE_KEY),
    isTokenAutoRefreshEnabled: true
  });
}

const db = getFirestore(app);
const storage = getStorage(app);


/* =====================================================
   EMAILJS CONFIGURATION
===================================================== */

const EMAILJS_CONFIG = {
  service_id: "service_booking_alerts",
  template_id: "template_wzpgp3x",
  user_id: "2HjAhhD231KHPh9rx"
};


/* =====================================================
   PAGE ELEMENTS
===================================================== */

const latestEl = document.querySelector("#latest");
const listEl = document.querySelector("#mixList");
const player = document.querySelector("#player");
const soundCloudHost = document.querySelector("#soundcloudHost");

const modal = document.querySelector("#bookingModal");
const form = document.querySelector("#bookingForm");
const status = document.querySelector("#bookingStatus");

const submitButton = form.querySelector('button[type="submit"]');

const bookingSuccess = document.querySelector("#bookingSuccess");

const eventDate = form.querySelector('input[name="eventDate"]');

eventDate.min = new Date()
  .toISOString()
  .slice(0, 10);


/* =====================================================
   HELPERS
===================================================== */

function escapeHTML(value = "") {
  return String(value).replace(
    /[&<>"']/g,
    c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    }[c])
  );
}

function closeBookingModal() {
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
}


/* =====================================================
   SOUNDCLOUD HELPERS
===================================================== */

function isSoundCloudUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    return (
      url.protocol === "https:" &&
      (
        host === "soundcloud.com" ||
        host === "www.soundcloud.com" ||
        host === "m.soundcloud.com" ||
        host.endsWith(".soundcloud.com")
      )
    );

  } catch {
    return false;
  }
}

function buildSoundCloudPlayerUrl(trackUrl) {
  const params = new URLSearchParams({
    url: trackUrl,
    auto_play: "false",
    hide_related: "true",
    show_comments: "false",
    show_user: "true",
    show_reposts: "false",
    show_teaser: "false",
    visual: "false"
  });

  return (
    "https://w.soundcloud.com/player/?" +
    params.toString()
  );
}


/* =====================================================
   SOUNDCLOUD FALLBACK
===================================================== */

function showSoundCloudFallback(mix) {

  soundCloudHost.hidden = false;

  soundCloudHost.innerHTML = `
    <div class="latest-card">

      <strong>
        ${escapeHTML(mix.name)}
      </strong>

      <p class="muted">
        This mix could not be played directly on this page.
      </p>

      <a
        class="action primary"
        href="${escapeHTML(mix.soundcloudUrl)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        ▶ OPEN IN SOUNDCLOUD
      </a>

    </div>
  `;
}


/* =====================================================
   PLAY SOUNDCLOUD MIX
===================================================== */

function playSoundCloudMix(mix) {

  if (
    !mix.soundcloudUrl ||
    !isSoundCloudUrl(mix.soundcloudUrl)
  ) {
    showSoundCloudFallback(mix);
    return;
  }

  /* Stop direct-upload audio */

  player.pause();
  player.removeAttribute("src");
  player.style.display = "none";

  /* Clear old SoundCloud player */

  soundCloudHost.innerHTML = "";
  soundCloudHost.hidden = false;

  /* Create SoundCloud iframe */

  const iframe = document.createElement("iframe");

  iframe.id = "soundcloudPlayer";
  iframe.width = "100%";
  iframe.height = "166";
  iframe.scrolling = "no";
  iframe.frameBorder = "0";
  iframe.allow = "autoplay";

  iframe.title = `SoundCloud player - ${mix.name}`;

  iframe.src = buildSoundCloudPlayerUrl(
    mix.soundcloudUrl
  );

  soundCloudHost.appendChild(iframe);

  soundCloudHost.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });

  /* Leave iframe visible if widget API is unavailable */

  if (!window.SC || !window.SC.Widget) {

    console.warn(
      "SoundCloud Widget API did not load. Leaving iframe visible."
    );

    return;
  }

  const widget = window.SC.Widget(iframe);

  /* READY */

  widget.bind(
    window.SC.Widget.Events.READY,
    () => {

      console.log(
        "SoundCloud widget READY:",
        mix.soundcloudUrl
      );

      try {
        widget.play();
      } catch (err) {
        console.warn(
          "SoundCloud play request failed.",
          err
        );
      }

    }
  );

  /* PLAY */

  widget.bind(
    window.SC.Widget.Events.PLAY,
    () => {
      console.log("SoundCloud playback started.");
    }
  );

  /* PAUSE */

  widget.bind(
    window.SC.Widget.Events.PAUSE,
    () => {
      console.log("SoundCloud playback paused.");
    }
  );

  /* FINISH */

  widget.bind(
    window.SC.Widget.Events.FINISH,
    () => {
      console.log("SoundCloud playback finished.");
    }
  );

  /* ERROR */

  widget.bind(
    window.SC.Widget.Events.ERROR,
    error => {

      console.error(
        "SoundCloud widget ERROR:",
        error
      );

      showSoundCloudFallback(mix);

    }
  );

}


/* =====================================================
   PLAY MIX
===================================================== */

async function playMix(mix) {

  /* SOUNDCLOUD */

  if (
    mix.sourceType === "soundcloud" &&
    mix.soundcloudUrl
  ) {
    playSoundCloudMix(mix);
    return;
  }

  /* DIRECT FIREBASE AUDIO */

  soundCloudHost.hidden = true;
  soundCloudHost.innerHTML = "";

  player.style.display = "";

  if (!mix.url) {

    console.error(
      "No playable URL for this mix.",
      mix
    );

    return;
  }

  player.src = mix.url;

  try {

    await player.play();

  } catch (err) {

    console.warn(
      "Browser prevented playback.",
      err
    );

  }

  player.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });

}


/* =====================================================
   LOAD MIXES
===================================================== */

async function loadMixes() {

  try {

    const snap = await getDocs(
      query(
        collection(db, "mixes"),
        orderBy("createdAt", "desc"),
        limit(50)
      )
    );

    const mixes = [];

    for (const docSnap of snap.docs) {

      const data = docSnap.data();

      const mix = {
        ...data,
        id: docSnap.id
      };

      /* SOUNDCLOUD */

      if (
        data.sourceType === "soundcloud" &&
        data.soundcloudUrl
      ) {

        mixes.push(mix);

        continue;
      }

      /* DIRECT UPLOAD */

      if (!data.storagePath) {
        continue;
      }

      try {

        mix.url = await getDownloadURL(
          ref(storage, data.storagePath)
        );

        mix.sourceType =
          mix.sourceType || "upload";

        mixes.push(mix);

      } catch (err) {

        console.warn(
          "Skipped unavailable mix",
          docSnap.id,
          err
        );

      }

    }


    /* =================================================
       LATEST MIX
    ================================================= */

    const latest =
      mixes.find(m => m.isLatest) ||
      mixes[0];

    latestEl.innerHTML = latest
      ? `
        <div class="latest-card">

          <span class="eyebrow">
            LATEST MIX
          </span>

          <strong>
            ${escapeHTML(latest.name)}
          </strong>

          <button
            class="play-latest"
            data-mix-id="${escapeHTML(latest.id)}"
            type="button"
          >
            ▶ PLAY
          </button>

        </div>
      `

      : `
        <div class="empty">
          No mixes have been published yet.
        </div>
      `;


    /* =================================================
       MORE MIXES
    ================================================= */

    const otherMixes = mixes.filter(
      m => !latest || m.id !== latest.id
    );

    listEl.innerHTML = otherMixes.length
      ? otherMixes.map(
          m => `
            <button
              class="mix-row"
              data-mix-id="${escapeHTML(m.id)}"
              type="button"
            >

              <span>
                ${escapeHTML(m.name)}
              </span>

              <b>▶</b>

            </button>
          `
        ).join("")

      : `
        <div class="empty">
          More mixes coming soon.
        </div>
      `;


    /* =================================================
       CONNECT PLAY BUTTONS
    ================================================= */

    const byId = new Map(
      mixes.map(m => [m.id, m])
    );

    document
      .querySelectorAll("[data-mix-id]")
      .forEach(btn => {

        btn.addEventListener(
          "click",
          async () => {

            const mix = byId.get(
              btn.dataset.mixId
            );

            if (mix) {
              await playMix(mix);
            }

          }
        );

      });

  } catch (err) {

    console.error("Mix load failed", err);

    latestEl.innerHTML = "";

    listEl.innerHTML = `
      <div class="empty">
        Mix library is unavailable.
        Please try again shortly.
      </div>
    `;

  }

}


/* =====================================================
   BOOKING MODAL
===================================================== */

document
  .querySelector("#bookingOpen")
  .onclick = () => {

    bookingSuccess.hidden = true;

    status.textContent = "";

    submitButton.hidden = false;

    modal.classList.add("show");

    modal.setAttribute(
      "aria-hidden",
      "false"
    );

  };

document
  .querySelector("#bookingClose")
  .onclick = closeBookingModal;

modal.addEventListener(
  "click",
  e => {

    if (e.target === modal) {
      closeBookingModal();
    }

  }
);

document.addEventListener(
  "keydown",
  e => {

    if (
      e.key === "Escape" &&
      modal.classList.contains("show")
    ) {
      closeBookingModal();
    }

  }
);


/* =====================================================
   EMAILJS BOOKING FIELD MAPPING
===================================================== */

function bookingEmailParams(data) {

  const value = (...keys) => {

    for (const key of keys) {

      const v = String(
        data[key] ?? ""
      ).trim();

      if (v) {
        return v;
      }

    }

    return "Not provided";

  };

  return {

    name: value(
      "requesterName",
      "name"
    ),

    event_type: value(
      "eventType",
      "event_type"
    ),

    event_date: value(
      "eventDate",
      "event_date",
      "date"
    ),

    event_time: value(
      "eventTime",
      "requestedTime",
      "requestTime",
      "event_time",
      "requested_time",
      "time"
    ),

    genre: value("genre"),

    email: value("email"),

    phone: value("phone"),

    deposit_method: value(
      "depositMethod",
      "preferredDepositMethod",
      "depositPreference",
      "deposit_method",
      "deposit",
      "paymentMethod"
    ),

    details: value("details")

  };

}


/* =====================================================
   SEND BOOKING EMAIL NOTIFICATION
===================================================== */

async function sendBookingNotification(data) {

  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    10000
  );

  try {

    const response = await fetch(
      "https://api.emailjs.com/api/v1.0/email/send",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({

          ...EMAILJS_CONFIG,

          template_params:
            bookingEmailParams(data)

        }),

        signal: controller.signal

      }
    );

    if (!response.ok) {

      throw new Error(
        "EmailJS returned HTTP " +
        response.status
      );

    }

    console.log(
      "Booking email notification accepted by EmailJS."
    );

  } finally {

    clearTimeout(timeout);

  }

}


/* =====================================================
   BOOKING FORM
===================================================== */

form.addEventListener(
  "submit",
  async e => {

    e.preventDefault();

    if (submitButton.disabled) {
      return;
    }

    if (!form.reportValidity()) {
      return;
    }

    const fd = new FormData(form);


    /* Honeypot spam protection */

    if (
      (fd.get("website") || "").trim()
    ) {

      status.textContent =
        "Unable to submit right now. Please call/text 347-771-7483.";

      return;

    }

    fd.delete("website");

    const data = Object.fromEntries(
      fd.entries()
    );


    /* Clean booking information */

    data.genre = (
      data.genre || "Open Format"
    ).trim();

    data.eventType =
      data.eventType.trim();

    data.requesterName =
      data.requesterName.trim();

    data.email =
      data.email.trim();

    data.phone =
      data.phone.trim();

    data.details = (
      data.details || ""
    ).trim();

    if (!data.details) {
      delete data.details;
    }

    data.createdAt =
      new Date().toISOString();

    data.status = "NEW";

    status.textContent = "Submitting…";

    submitButton.disabled = true;


    try {


      /* =============================================
         STEP 1: SAVE BOOKING TO FIREBASE
      ============================================= */

      await addDoc(
        collection(db, "bookings"),
        data
      );


      /* =============================================
         STEP 2: SEND EMAIL NOTIFICATION

         Email failure will not cancel the booking.
      ============================================= */

      try {

        await sendBookingNotification(data);

      } catch (emailError) {

        console.warn(
          "Booking saved; email notification not confirmed.",
          emailError
        );

      }


      /* =============================================
         STEP 3: SHOW SUCCESS MESSAGE
      ============================================= */

      form.reset();

      eventDate.min =
        new Date()
          .toISOString()
          .slice(0, 10);

      status.textContent = "";

      submitButton.hidden = true;

      bookingSuccess.hidden = false;


    } catch (err) {

      console.error(
        "Booking submission failed",
        err
      );

      status.textContent =
        "Unable to submit right now. Please call/text 347-771-7483.";

    } finally {

      submitButton.disabled = false;

    }

  }
);


/* =====================================================
   START
===================================================== */

loadMixes();

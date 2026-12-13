import "./shell.css";
import back from "@material-symbols/svg-400/rounded/arrow_back.svg";
import forward from "@material-symbols/svg-400/rounded/arrow_forward.svg";
import train from "@material-symbols/svg-400/rounded/fitness_center.svg";
import history from "@material-symbols/svg-400/rounded/history.svg";
import home from "@material-symbols/svg-400/rounded/home.svg";
import layers from "@material-symbols/svg-400/rounded/layers.svg";
import settings from "@material-symbols/svg-400/rounded/settings.svg";
import insights from "@material-symbols/svg-400/rounded/show_chart.svg";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useSyncExternalStore } from "react";
import { getStatus, subscribe } from "../offline/client";
import mark from "../assets/mark.svg";
import orbit from "../assets/orbit.svg";
import { Icon, IconButton, iconAction } from "../shared/Actions";

export const destinations = [
  {
    path: "/",
    title: "Home",
    icon: home,
    description: "",
  },
  {
    path: "/train",
    title: "Train",
    icon: train,
    description: "Your routines and workout options will appear here.",
  },
  {
    path: "/history",
    title: "History",
    icon: history,
    description: "Your completed workouts will appear here.",
  },
  {
    path: "/insights",
    title: "Insights",
    icon: insights,
    description: "Your strength and training trends will appear here.",
  },
] as const;

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 font-display font-extrabold leading-tight tracking-tight">
      <img src={mark} alt="" width="40" height="32" className="w-[1.35em]" />
      <span className="@max-[14rem]:sr-only">
        Rep<span className="text-aqua">Wise</span>
      </span>
    </span>
  );
}

function PrimaryNav() {
  return (
    <nav
      aria-label="Primary"
      className="@max-[17rem]:px-2 @max-[17rem]:pt-1 @max-[17rem]:pb-[max(0.25rem,env(safe-area-inset-bottom))] z-10 col-start-1 row-start-3 border-t border-divider bg-surface px-[max(0.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] @min-[60rem]:row-start-1 @min-[60rem]:place-self-center @min-[60rem]:border-0 @min-[60rem]:bg-transparent @min-[60rem]:p-0"
    >
      <div className="mx-auto grid max-w-xl grid-cols-2 gap-1 @min-[17rem]:grid-cols-4 @min-[60rem]:flex @min-[60rem]:max-w-none @min-[60rem]:gap-2">
        {destinations.map(({ path, title, icon }) => (
          <NavLink
            end
            key={path}
            to={path}
            className="@max-[17rem]:min-h-[48px] @max-[17rem]:flex-row @max-[17rem]:py-1 flex min-h-touch flex-col items-center justify-center gap-1 rounded-control py-2 text-label font-medium text-muted transition-colors hover:bg-raised hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:font-bold aria-[current=page]:text-aqua @min-[60rem]:flex-row @min-[60rem]:gap-2 @min-[60rem]:rounded-full @min-[60rem]:px-5 @min-[60rem]:text-body"
          >
            <Icon src={icon} size={23} />
            {title}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function Header() {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const inSettings = pathname.toLowerCase().replace(/\/+$/, "") === "/settings";
  function goBack() {
    if (state?.from) navigate(-1);
    else navigate("/", { replace: true });
  }
  return (
    <header className="@max-[17rem]:[&_:is(a,button)]:size-[48px] col-start-1 row-start-1 border-b border-divider pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-1 px-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] py-[12px] @min-[60rem]:px-8 @min-[60rem]:py-4">
        <span className="flex text-[1.375rem] sm:text-screen">
          <Wordmark />
        </span>
        {inSettings ? (
          <IconButton icon={back} label="Back" onClick={goBack} />
        ) : (
          <Link
            to="/settings"
            aria-label="Settings"
            state={{ from: pathname }}
            className={iconAction}
          >
            <Icon src={settings} size={25} />
          </Link>
        )}
      </div>
    </header>
  );
}

function OfflineNotice() {
  const status = useSyncExternalStore(subscribe, getStatus, getStatus);
  const { pathname } = useLocation();
  if (
    pathname.toLowerCase().startsWith("/settings") ||
    (!status.update && status.state !== "unavailable")
  )
    return null;
  return (
    <div
      role="status"
      className="mx-auto my-2 flex w-full max-w-[65rem] flex-wrap items-center justify-between gap-x-3 rounded-control bg-raised px-4 text-body"
    >
      <span>{status.update ? "Update available" : "Offline setup incomplete"}</span>
      <Link
        state={{ from: pathname }}
        to="/settings"
        className="inline-flex min-h-touch items-center font-bold text-aqua underline"
      >
        Review in Settings
      </Link>
    </div>
  );
}

export function Shell() {
  const { pathname } = useLocation();
  const detail = /^\/(train\/(preview|edit|templates|library)|workout\/)/i.test(pathname);
  return (
    <div className="@container grid h-dvh min-h-[336px] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto]">
      <a
        href="#main"
        className="absolute -top-32 left-4 z-20 rounded-control bg-aqua px-4 py-3 text-on-aqua focus:top-4"
      >
        Skip to content
      </a>
      {!detail && <Header />}
      {!detail && <PrimaryNav />}
      <main
        id="main"
        tabIndex={-1}
        className="shell-main safe-frame col-start-1 row-start-2 flex min-w-0 flex-col overflow-y-auto"
      >
        <OfflineNotice />
        <Outlet />
      </main>
    </div>
  );
}

type Screen = { title: string; description: string; icon: string; path: string };

export function Placeholder({ item }: { item: Screen }) {
  return (
    <div className="placeholder-screen my-auto flex w-full min-w-0 flex-col items-center text-center">
      <div
        aria-hidden="true"
        className="placeholder-art relative mb-3 grid w-full max-w-lg place-items-center"
      >
        <img src={orbit} alt="" className="w-full" />
        <span className="absolute grid h-full w-full place-items-center text-aqua">
          <Icon src={item.icon} size={80} />
        </span>
      </div>
      <div className="flex min-w-0 flex-col items-center">
        <h1 tabIndex={-1} className="rounded-lg text-screen sm:text-value">
          {item.title}
        </h1>
        <p className="mt-3 max-w-[34ch] text-balance text-muted sm:text-base">{item.description}</p>
        {import.meta.env.DEV && (
          <Link
            to="/dev/components"
            className="mt-4 @min-[17rem]:mt-6 inline-flex min-h-touch max-w-full items-center justify-center gap-2 rounded-control bg-selected px-2 @min-[17rem]:px-4 py-2 font-semibold text-aqua transition-colors hover:bg-raised @min-[17rem]:rounded-full"
          >
            <span className="hidden @min-[17rem]:flex">
              <Icon src={layers} size={20} />
            </span>
            Component preview
            <span className="hidden @min-[17rem]:flex">
              <Icon src={forward} size={19} />
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}

export function UnknownRoute() {
  return (
    <div className="my-auto grid justify-items-center gap-5 text-center">
      <h1 tabIndex={-1} className="text-screen">
        Page not found
      </h1>
      <Link
        to="/"
        className="inline-flex min-h-touch items-center rounded-control bg-aqua px-5 font-bold text-on-aqua"
      >
        Go to Home
      </Link>
    </div>
  );
}

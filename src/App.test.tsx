import {
  act,
  fireEvent,
  render,
  screen,
  cleanup,
  within,
} from "@testing-library/react";
import { Homepage } from "./Homepage";
import { content, Language, STUDENT_URL, TUTOR_URL } from "./siteContent";
import App from "./App";

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  jest.useFakeTimers();
  localStorage.setItem("uiren:tour:v2", "done");
  sessionStorage.setItem("uiren:intro:v2", "done");
  window.history.replaceState(null, "", "/");
});
afterEach(() => {
  cleanup();
  jest.clearAllTimers();
  jest.useRealTimers();
});

test.each<Language>(["ru", "kz", "en"])(
  "localized homepage %s preserves all subjects and application URLs",
  (language) => {
    render(<Homepage language={language} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      content[language].headline.join(" "),
    );
    expect(document.documentElement.lang).toBe(content[language].lang);
    expect(
      screen.getByRole("link", { name: new RegExp(content[language].student) }),
    ).toHaveAttribute("href", STUDENT_URL);
    expect(
      screen.getAllByRole("link", {
        name: new RegExp(content[language].volunteer),
      })[0],
    ).toHaveAttribute("href", TUTOR_URL);
    const subjects = document.querySelector(".subjects-grid") as HTMLElement;
    expect(within(subjects).getAllByRole("link")).toHaveLength(9);
    expect(document.querySelectorAll("details")).toHaveLength(5);
  },
);

test("subject filters keep working application destinations", () => {
  render(<Homepage language="ru" />);
  fireEvent.click(screen.getByRole("button", { name: "Языки" }));
  const grid = document.querySelector(".subjects-grid") as HTMLElement;
  expect(within(grid).getAllByRole("link")).toHaveLength(3);
  expect(
    within(grid).getByRole("link", { name: "Выбрать предмет: Казахский язык" }),
  ).toHaveAttribute("href", STUDENT_URL);
  expect(within(grid).queryByText("Математика")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Все предметы/ }));
  expect(within(grid).getAllByRole("link")).toHaveLength(9);
});

test("tour supports next, back, focus containment and Escape completion", () => {
  render(<Homepage language="ru" />);
  const trigger = screen.getAllByRole("button", {
    name: "Экскурсия по сайту",
  })[0];
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog");
  expect(
    within(dialog).getByText("Добро пожаловать в Үйрен"),
  ).toBeInTheDocument();
  expect(document.getElementById("site-content")).toHaveAttribute("inert");
  fireEvent.click(within(dialog).getByRole("button", { name: /Далее/ }));
  expect(within(dialog).getByText("Найдите свой предмет")).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Назад" }));
  expect(
    within(dialog).getByText("Добро пожаловать в Үйрен"),
  ).toBeInTheDocument();
  const next = within(dialog).getByRole("button", { name: /Далее/ });
  next.focus();
  fireEvent.keyDown(next, { key: "Tab" });
  expect(within(dialog).getByRole("button", { name: "Закрыть" })).toHaveFocus();
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(document.getElementById("site-content")).not.toHaveAttribute("inert");
  expect(trigger).toHaveFocus();
  expect(localStorage.getItem("uiren:tour:v2")).toBe("done");
});

test("mobile navigation opens and closes with Escape", () => {
  render(<Homepage language="en" />);
  const menu = screen.getByRole("button", { name: "Menu" });
  fireEvent.click(menu);
  expect(menu).toHaveAttribute("aria-expanded", "true");
  expect(document.getElementById("mobile-navigation")).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(menu).toHaveAttribute("aria-expanded", "false");
  expect(document.getElementById("mobile-navigation")).not.toBeInTheDocument();
});

test("legacy language hash routes still render localized content", () => {
  window.history.replaceState(null, "", "/#/kz");
  render(<App />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "Білім әркімге",
  );
  expect(document.documentElement.lang).toBe("kk");
});

test("intro animates real interface elements and skip preserves their identity", () => {
  sessionStorage.removeItem("uiren:intro:v2");
  const cancel = jest.fn();
  const animate = jest.fn(() => ({ cancel }) as unknown as Animation);
  Element.prototype.animate = animate;
  render(<Homepage language="ru" />);
  const applyLink = screen.getByRole("link", { name: /Начать обучение/ });
  expect(animate).toHaveBeenCalledTimes(2);
  expect(document.querySelector(".intro-active")).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: /Пропустить вступление/ }),
  );
  expect(document.querySelector(".intro-active")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Начать обучение/ })).toBe(applyLink);
  expect(sessionStorage.getItem("uiren:intro:v2")).toBe("done");
  expect(cancel).toHaveBeenCalled();
  act(() => {
    jest.advanceTimersByTime(3200);
  });
});

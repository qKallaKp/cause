import { useEffect, useRef, type Dispatch } from 'react';
import type { Action, AppState } from '../state/reducer';
import { Banner, Button, Checkbox, Details, HeadingGroup, InfoCell, Input, Logo, ProgressBar, CheckStep } from '../components/ui';
import { VerdictCard } from '../components/VerdictCard';
import { GROUPS, SCENARIOS, getScenario } from '../data/scenarios';
import type { RunStep } from '../engine/engine';

type D = Dispatch<Action>;

// Тексты экранов сверены с макетом Figma (страница Main).

export function Welcome({ s, d }: { s: AppState; d: D }) {
  return (
    <>
      <Logo />
      <HeadingGroup title="Добро пожаловать в Cause">Cause выясняет, почему не открывается сайт или не работает интернет, и объясняет причину простыми словами.</HeadingGroup>
      <div className="cells">
        <InfoCell label="Что проверяем" index="01">Подключение к сети, дата и время, сетевые настройки компьютера, популярные сайты и нужный вам сайт.</InfoCell>
        <InfoCell label="Чего не делаем" index="02">Не читаем историю браузера и содержимое страниц. Не чиним и не обходим ограничения.</InfoCell>
      </div>
      <div className="consent-row">
        <div className="consent">
          <Checkbox checked={s.consent} onChange={() => d({ type: 'toggleConsent' })}>Согласен с проверками</Checkbox>
          <p className={`t-body-s muted consent-hint${s.consent ? ' is-hidden' : ''}`} aria-hidden={s.consent || undefined}>Отметьте согласие, чтобы продолжить.</p>
        </div>
        <div className="btn-row">
          <Button disabled={!s.consent} onClick={() => d({ type: 'start' })}>Начать</Button>
          <Button kind="secondary" onClick={() => window.causeWindow?.close()}>Выйти</Button>
        </div>
      </div>
    </>
  );
}

export function Main({ s, d }: { s: AppState; d: D }) {
  return (
    <>
      <HeadingGroup title="Почему не работает?">Укажите сайт или оставьте поле пустым: проверим весь интернет.</HeadingGroup>
      <Input
        label="Адрес сайта"
        placeholder="Например, example.ru"
        hint="Можно оставить пустым: проверим весь интернет"
        error={s.error ? 'Похоже на неверный адрес. Проверьте и повторите.' : undefined}
        value={s.target}
        onChange={(v) => d({ type: 'setTarget', value: v })}
        onEnter={() => d({ type: 'submit' })}
      />
      <div className="btn-row"><Button onClick={() => d({ type: 'submit' })}>Почему не работает?</Button></div>
    </>
  );
}

export function Progress({ d, steps }: { s: AppState; d: D; steps: RunStep[] }) {
  const done = steps.filter((x) => x.state === 'done').length;
  const value = steps.length ? done / steps.length : 0;
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <>
      <HeadingGroup title="Проверяем…" titleRef={ref} />
      <ProgressBar value={value} />
      <ul className="check-list" aria-live="polite">{steps.map((x) => <CheckStep key={x.id} label={x.label} state={x.state} note={x.note} />)}</ul>
      <div className="btn-row"><Button kind="ghost" onClick={() => d({ type: 'cancel' })}>Отмена</Button></div>
    </>
  );
}

export function Result({ s, d }: { s: AppState; d: D }) {
  const sc = getScenario(s.outcomeId ?? '21');
  const site = s.site;
  const live = s.live;
  const vpn = live ? live.vpn : sc.vpn;
  return (
    <>
      {!live && <Banner tone="warning">Пример результата: это заготовленный сценарий, проверки не выполнялись.</Banner>}
      {vpn && <Banner>Включён VPN: проверка идёт через него, результат может отличаться.</Banner>}
      <VerdictCard s={sc} site={site} />
      <Details steps={live?.steps ?? sc.steps} tech={live?.tech ?? sc.tech} site={site || 'сайт'} />
      <div className="btn-row">
        <Button onClick={() => d({ type: 'retry' })}>Повторить проверку</Button>
        <Button kind="secondary" onClick={() => d({ type: 'otherSite' })}>Другой сайт</Button>
        {s.fromNavigator && <Button kind="ghost" onClick={() => d({ type: 'close' })}>К навигатору</Button>}
      </div>
    </>
  );
}

export function Navigator({ d }: { d: D }) {
  return (
    <>
      <HeadingGroup title="Навигатор сценариев">Служебный экран прототипа: выберите итог проверки, чтобы сразу увидеть нужный экран результата.</HeadingGroup>
      {GROUPS.map((g) => (
        <section key={g.id} className="nav-group" aria-label={g.title}>
          <p className="t-mono muted">{g.title}</p>
          <div className="nav-grid">
            {g.ids.map((id) => {
              const sc = SCENARIOS.find((x) => x.id === id)!;
              return (<Button key={id} kind="secondary" onClick={() => d({ type: 'openOutcome', outcomeId: id })}>{sc.navLabel}</Button>);
            })}
          </div>
        </section>
      ))}
      <div className="btn-row"><Button kind="ghost" onClick={() => d({ type: 'close' })}>Назад</Button></div>
    </>
  );
}

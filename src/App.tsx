import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import type {PluginClient} from '@host/plugin-sdk'
import {isSidebarItemId, normalizeSidebarItems} from '@host/shared/general-settings'
import {applySidebarItems, loadSidebarItems, onSidebarItemsChange, readSidebarItems} from '@host/renderer/src/sidebar'
import type {AccountState} from '@host/shared/accounts'
import type {CalendarView} from '@host/shared/calendar'
import type {MailItem} from '@host/shared/mail'
import {type MessagePreferences, validateRequiredMessagePreferences} from '@host/shared/message-preferences'
import type {Notice, NoticeRef} from '@host/shared/notices'
import type {PluginPageLink, PluginServices, PluginViewState} from '@host/shared/plugins'
import {CalendarPage} from '@host/renderer/src/CalendarPage'
import {DailyReportPage} from '@host/renderer/src/DailyReportPage'
import {DashboardPage} from '@host/renderer/src/DashboardPage'
import {Icon} from '@host/renderer/src/Icon'
import {PluginReadmes} from '@host/renderer/src/plugins/PluginReadme'
import {SummaryQueuePanel} from '@host/renderer/src/SummaryQueuePanel'
import {TodosPage} from '@host/renderer/src/TodosPage'
import {type ArchivePage, pages, WindowBar} from './Archive'
import {activateChatWithEnter, activateFormButton, activateFormWithEnter} from './form-actions'
import {Settings, type SettingsTab, settingsTabs, tabAllowed} from './Settings'
type PluginPageRoute = `plugin.${string}`
type Route = ArchivePage | PluginPageRoute
const isPluginRoute = (route: string): route is PluginPageRoute => route.startsWith('plugin.')
const ChatPage = lazy(() => import('@host/renderer/src/ChatPage').then(module => ({default: module.ChatPage})))
const MailboxPage = lazy(() => import('@host/renderer/src/MailboxPage').then(module => ({default: module.MailboxPage})))
const NoticesPage = lazy(() => import('@host/renderer/src/NoticesPage').then(module => ({default: module.NoticesPage})))

export function App({client, services}: { client: PluginClient; services: PluginServices }) {
    const [route, setRoute] = useState<Route>('dashboard')
    const pluginPages = useMemo<PluginPageLink[]>(() => client.state.pages ?? [], [client])
    const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(() => client.state.openPlugins ? 'plugins' : null)
    const [managerState, setManagerState] = useState(() => client.state)
    const [account, setAccount] = useState<AccountState | null>(null)
    const [accountError, setAccountError] = useState('')
    const [accountRequest, setAccountRequest] = useState(0)
    const [profile, setProfile] = useState<{ username: string; valid: boolean } | null>(null)
    const [unread, setUnread] = useState<{ username: string | null; unread: boolean } | null>(null)
    const [calendarView, setCalendarView] = useState<CalendarView>('week')
    const [notice, setNotice] = useState<Notice | null>(null)
    const [mail, setMail] = useState<MailItem | null>(null)
    const [windowError, setWindowError] = useState('')
    const main = useRef<HTMLElement>(null)
    const accountChanged = useRef(false)
    const username = account?.status === 'signed-in' ? account.username : null
    const currentProfile = profile?.username === username ? profile : null
    const loading = (!account && !accountError) || (!!username && !currentProfile)
    const canOpenPages = !!username && currentProfile?.valid === true
    const requiredTab = !username ? 'account' : canOpenPages ? null : 'messages'
    const activeRoute = settingsTab !== null || (!loading && account && requiredTab)
        ? 'settings' : route
    const activeTab = settingsTab !== null && tabAllowed(settingsTab, requiredTab)
        ? settingsTab : requiredTab ?? 'general'

    const [sidebar, setSidebar] = useState(readSidebarItems)
    const navigation = useMemo(() => normalizeSidebarItems(sidebar, pluginPages.map(page => page.route))
        .filter(item => item.enabled), [sidebar, pluginPages])

    useEffect(() => {
        const unsubscribe = onSidebarItemsChange(setSidebar)
        const stop = services.generalSettings.onSidebarChanged(applySidebarItems)
        void loadSidebarItems()
        return () => {
            unsubscribe()
            stop()
        }
    }, [services])

    useEffect(() => {
        const first = navigation[0]
        if (first) setRoute(current => navigation.some(item => item.id === current) ? current : first.id)
    }, [navigation])

    useEffect(() => {
        function closeSettings(event: KeyboardEvent) {
            if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog:modal')) return
            if (canOpenPages && settingsTab) {
                setSettingsTab(null)
                main.current?.focus({preventScroll: true})
            }
        }
        window.addEventListener('keydown', closeSettings)
        return () => window.removeEventListener('keydown', closeSettings)
    }, [canOpenPages, settingsTab])

    const hasUnread = !!username && unread?.username === username && unread.unread
    useEffect(() => {
        let handled: number | undefined

        function applyManager(state: PluginViewState) {
            if (!state.openPlugins || state.managerSequence === handled) return
            handled = state.managerSequence
            setManagerState(state)
            setSettingsTab('plugins')
        }

        const unsubscribe = client.onState(applyManager)
        applyManager(client.state)
        return unsubscribe
    }, [client])

    useEffect(() => {
        client.ready()
    }, [client])

    useEffect(() => {
        let active = true
        void services.accounts.getState().then(result => {
            if (!active || accountChanged.current) return
            if (result.ok) setAccount(result.data)
            else setAccountError(result.error)
        })
        return () => {
            active = false
        }
    }, [services, accountRequest])

    useEffect(() => {
        if (!username) return
        let active = true
        let changed = false
        void services.messagePreferences.get().then(result => {
            if (active) setProfile(current => current?.username === username ? current : {
                username, valid: result.ok && validateRequiredMessagePreferences(result.data).ok
            })
        })
        const unsubscribe = services.notices.onUnreadChanged(state => {
            if (!active || state.username !== username) return
            changed = true
            setUnread(state)
        })
        void services.notices.unreadState().then(result => {
            if (active && !changed && result.ok) setUnread(result.data)
        })
        return () => {
            active = false
            unsubscribe()
        }
    }, [services, username])

    useEffect(() => {
        if (main.current) main.current.scrollTop = 0
    }, [activeRoute])

    useEffect(() => {
        let active = true
        let dispose: (() => void) | undefined
        void client.pages.onNavigate(next => {
            if (!active) return
            if (next.startsWith('settings.')) {
                const tab = settingsTabs.find(item => next === `settings.${item.id}`)?.id
                if (tab && tabAllowed(tab, requiredTab)) openSettings(tab)
            } else if (!canOpenPages) return
            else if (next.startsWith('page.')) {
                const page = next.slice(5)
                if (page in pages) openPage(page as ArchivePage)
            } else if (isPluginRoute(next)) {
                openPluginPage(next)
            }
        }).then(stop => {
            if (active) dispose = stop
            else stop()
        }).catch(() => undefined)
        return () => {
            active = false
            dispose?.()
        }
    }, [client, canOpenPages, requiredTab])

    function changeAccount(next: AccountState) {
        accountChanged.current = true
        setAccount(next)
        setAccountError('')
        if (next.status === account?.status && next.username === account.username) return
        setProfile(null)
        setUnread(null)
        setNotice(null)
        setMail(null)
        setSettingsTab(null)
        setRoute('dashboard')
    }

    function openPage(page: ArchivePage, initialView: CalendarView = 'week') {
        if (!canOpenPages) return
        if (page === 'calendar') setCalendarView(initialView)
        setSettingsTab(null)
        setRoute(page)
        main.current?.focus({preventScroll: true})
    }

    function openPluginPage(next: PluginPageRoute) {
        if (!canOpenPages) return
        setSettingsTab(null)
        setRoute(next)
        main.current?.focus({preventScroll: true})
    }

    function openSettings(next: SettingsTab = requiredTab ?? 'general') {
        setSettingsTab(next)
        main.current?.focus({preventScroll: true})
    }

    function openNotice(item: Notice) {
        setNotice(item)
        openPage('notices')
    }

    async function openSummary(ref: NoticeRef) {
        const result = await services.notices.getNotice(ref)
        if (!result.ok) throw new Error(result.error)
        openNotice(result.data)
    }

    function openMail(item: MailItem) {
        setMail(item)
        openPage('mail')
    }

    function runWindowAction(action: () => Promise<void>) {
        setWindowError('')
        void action().catch(error => setWindowError(error instanceof Error ? error.message : '窗口操作失败。'))
    }

    const changeProfile = useCallback((value: MessagePreferences) => {
        if (!username) return
        const valid = validateRequiredMessagePreferences(value).ok
        setProfile({username, valid})
        if (valid && requiredTab === 'messages') {
            setSettingsTab(null)
            setRoute('dashboard')
        }
    }, [username, requiredTab])

    return <PluginReadmes initialIds={[]}>
        <div className="archive-app archive-terminal" onClick={activateFormButton} onKeyDown={activateFormWithEnter}
             onKeyDownCapture={activateChatWithEnter}>
            <WindowBar client={client} onAction={runWindowAction}/>
            {windowError && <div className="archive-window-error" role="alert">
                {windowError}
                <button type="button" className="archive-icon-button" aria-label="关闭提示"
                        onClick={() => setWindowError('')}><Icon name="close"/></button>
            </div>}

            <div className="ba-tools">
                {canOpenPages && !isPluginRoute(activeRoute) &&
                    <SummaryQueuePanel key={username} username={username} onOpenNotice={openSummary}/>}
                <button aria-label="设置" title="设置" aria-pressed={activeRoute === 'settings'}
                        onClick={() => settingsTab && canOpenPages ? setSettingsTab(null) : openSettings()}>
                    <Icon name="settings"/>
                </button>
            </div>
                    <main className="archive-content main-content" ref={main} tabIndex={-1}>
                        {activeRoute === 'settings' ?
                            <Settings tab={activeTab} requiredTab={requiredTab} signedIn={!!username}
                                      account={account} pluginTab={managerState.pluginTab ?? 'local'}
                                      managerSequence={managerState.managerSequence} pluginPages={pluginPages}
                                      onAccount={changeAccount}
                                      onTab={setSettingsTab}
                                      onProfileChange={changeProfile}/> : loading ?
                                <div className="archive-state" role="status">正在载入…</div> : accountError ?
                                    <div className="archive-state"><p role="alert">{accountError}</p>
                                        <button type="button" className="secondary-button" onClick={() => {
                                            setAccountError('')
                                            setAccountRequest(value => value + 1)
                                        }}>重新读取账号状态
                                        </button>
                                    </div> : canOpenPages && <>
                                    {activeRoute === 'daily' && <DailyReportPage key={username} onMail={openMail}/>}
                                    {activeRoute === 'dashboard' && <DashboardPage key={username} onNavigate={openPage}
                                                                                   onOpenNotice={openNotice}
                                                                                   onOpenMail={openMail}/>}
                                    {activeRoute === 'calendar' &&
                                        <CalendarPage key={`${username}:${calendarView}`} initialView={calendarView}/>}
                                    {activeRoute === 'todos' && <TodosPage key={username}/>}
                                    {isPluginRoute(activeRoute) &&
                                        <PluginPageHost key={activeRoute} client={client} route={activeRoute}/>}
                                    <Suspense fallback={<div className="archive-state"
                                                             role="status">正在载入页面…</div>}>
                                        {activeRoute === 'notices' && <NoticesPage key={username} noticeToOpen={notice}
                                                                                   onNoticeOpened={() => setNotice(null)}
                                                                                   onLogin={() => openSettings('account')}/>}
                                        {activeRoute === 'mail' && <MailboxPage key={username} initialMail={mail}
                                                                                onInitialMailOpened={() => setMail(null)}
                                                                                onSettings={() => openSettings('mail')}/>}
                                        {activeRoute === 'chat' && <ChatPage key={username} username={username}
                                                                             onOpenNotice={openNotice}
                                                                             onSettings={() => openSettings('llm')}/>}
                                    </Suspense>
                                </>}
                    </main>

            <nav aria-label="校园导航" className="ba-nav">
                {navigation.map(({id}) => {
                    if (!isSidebarItemId(id)) {
                        const page = pluginPages.find(item => item.route === id)
                        return page && <button key={id} disabled={!canOpenPages}
                            aria-current={activeRoute === id ? 'page' : undefined}
                            onClick={() => openPluginPage(id)}>{page.title}</button>
                    }
                    return <button key={id} disabled={!canOpenPages} aria-current={activeRoute === id ? 'page' : undefined}
                            onClick={() => openPage(id)}>
                        <Icon name={pages[id].icon}/>{pages[id].label}
                        {id === 'notices' && hasUnread && <i aria-label="未读"/>}
                    </button>
                })}
                <button aria-current={activeRoute === 'settings' ? 'page' : undefined} onClick={() => openSettings('plugins')}>
                    <Icon name="settings"/>插件
                </button>
            </nav>
        </div>
    </PluginReadmes>
}

function PluginPageHost({client, route}: { client: PluginClient; route: PluginPageRoute }) {
    const host = useRef<HTMLDivElement>(null)
    const [error, setError] = useState('')
    useEffect(() => {
        const element = host.current
        if (!element) return
        let active = true
        let frame = 0
        const region = () => {
            const rect = element.getBoundingClientRect()
            return {x: rect.left, y: rect.top, width: rect.width, height: rect.height}
        }
        void client.pages.open(route, region()).catch(reason => {
            if (active) setError(reason instanceof Error ? reason.message : '无法打开插件页面。')
        })
        const observer = new ResizeObserver(() => {
            cancelAnimationFrame(frame)
            frame = requestAnimationFrame(() => {
                void client.pages.setRegion(region()).catch(() => undefined)
            })
        })
        observer.observe(element)
        return () => {
            active = false
            observer.disconnect()
            cancelAnimationFrame(frame)
            void client.pages.close().catch(() => undefined)
        }
    }, [client, route])
    return <div className="archive-plugin-page" ref={host}>
        {error
            ? <div className="archive-state"><p role="alert">{error}</p></div>
            : <div className="archive-state" role="status">正在载入插件页面…</div>}
    </div>
}


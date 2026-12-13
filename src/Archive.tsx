import {useEffect, useRef, useState} from 'react'
import type {PluginClient} from '@host/plugin-sdk'
import {Icon} from '@host/renderer/src/Icon'

export const pages = {
    daily: {label: '日报', icon: 'news', keyword: 'daily 日报 每日 概览 建议'},
    dashboard: {label: '仪表盘', icon: 'dashboard', keyword: 'dashboard 首页 校园'},
    notices: {label: '通知', icon: 'notices', keyword: 'notices 消息 公告 摘要'},
    chat: {label: '聊天', icon: 'chat', keyword: 'chat 会话 对话 助手'},
    mail: {label: '邮箱', icon: 'mail', keyword: 'mail 邮件 收件箱'},
    calendar: {label: '日历', icon: 'calendar', keyword: 'calendar 课表 考试 日程'},
    todos: {label: '待办', icon: 'todo', keyword: 'todos 任务 待办事项'}
} as const

export type ArchivePage = keyof typeof pages

export function WindowBar({client, onAction}: {
    client: PluginClient;
    onAction: (action: () => Promise<void>) => void
}) {
    const dragArea = useRef<HTMLDivElement>(null)
    const [maximized, setMaximized] = useState(false)

    useEffect(() => {
        const area = dragArea.current!
        let active = true
        let changed = false
        const stop = client.window.onMaximizedChanged(value => {
            changed = true
            if (active) setMaximized(value)
        })
        void client.window.isMaximized().then(value => {
            if (active && !changed) setMaximized(value)
        }).catch(() => undefined)

        function publish() {
            const {x, y, width, height} = area.getBoundingClientRect()
            void client.window.setDragRegions([{x, y, width, height}]).catch(() => undefined)
        }

        const observer = new ResizeObserver(publish)
        observer.observe(area)
        return () => {
            active = false
            observer.disconnect()
            void stop.then(dispose => dispose(), () => undefined)
        }
    }, [client])

    const maximizeLabel = maximized ? '还原窗口' : '最大化'
    return <header className="archive-window">
        <div className="archive-identity" ref={dragArea}>
            <img src="./logo.png" alt="FduNav"/>
        </div>
        <div className="archive-window-controls" aria-label="窗口控制"
             onMouseDown={event => {
                 if (event.button === 0) event.preventDefault()
             }}>
            <button type="button" className="window-button" aria-label="最小化" title="最小化"
                    onClick={() => onAction(client.window.minimize)}><Icon name="minimize"/></button>
            <button type="button" className="window-button" aria-label={maximizeLabel} title={maximizeLabel}
                    onClick={() => onAction(client.window.toggleMaximize)}><Icon
                name={maximized ? 'restore' : 'maximize'}/></button>
            <button type="button" className="window-button window-close" aria-label="关闭窗口" title="关闭窗口"
                    onClick={() => onAction(client.window.close)}><Icon name="close"/></button>
        </div>
    </header>
}

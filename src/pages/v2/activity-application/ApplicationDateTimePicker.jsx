import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import V2Modal from '../../../components/v2/common/modal/V2Modal';
import './ApplicationDateTimePicker.scss';

const vietnamDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
const calendarMonth = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', month: 'long' });
const calendarDay = new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', dateStyle: 'full' });
const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const pad = value => String(value).padStart(2, '0');
const hours = Array.from({ length: 24 }, (_, hour) => pad(hour));
const minutes = Array.from({ length: 60 }, (_, minute) => pad(minute));

export default function ApplicationDateTimePicker({ id, name, label, value, onChange, invalid, describedBy }) {
    const [picker, setPicker] = useState(null);
    const [date = '', time = ''] = (value || '').split('T');
    const [year, month, day] = date.split('-');
    const calendarYear = picker?.month.getUTCFullYear();
    const monthIndex = picker?.month.getUTCMonth();
    const close = () => setPicker(null);
    const open = () => {
        const today = vietnamDate.format(new Date());
        const [visibleYear, visibleMonth] = (date || today).split('-').map(Number);
        setPicker({
            today, date, month: new Date(Date.UTC(visibleYear, visibleMonth - 1, 1)),
            hour: time.slice(0, 2), minute: time.slice(3, 5),
        });
    };
    const change = patch => setPicker(current => ({ ...current, ...patch }));
    const moveMonth = (year, monthIndex) => change({ month: new Date(Date.UTC(year, monthIndex, 1)) });
    const selectYear = (year) => {
        const visibleMonth = new Date(Date.UTC(year, monthIndex, 1));
        const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
        const selectedDay = Math.min(Number(picker.date.slice(-2)), lastDay);
        change({ month: visibleMonth, date: picker.date ? `${visibleMonth.toISOString().slice(0, 8)}${pad(selectedDay)}` : '' });
    };
    const apply = () => {
        onChange(`${picker.date}T${picker.hour}:${picker.minute}`);
        close();
    };

    let offset = 0;
    let days = [];
    let years = [];
    if (picker) {
        offset = (picker.month.getUTCDay() + 6) % 7;
        const count = new Date(Date.UTC(calendarYear, monthIndex + 1, 0)).getUTCDate();
        days = Array.from({ length: count }, (_, index) => new Date(Date.UTC(calendarYear, monthIndex, index + 1)));
        years = Array.from({ length: 21 }, (_, index) => calendarYear - 10 + index);
    }

    return (
        <>
            <button id={id} name={name} className="v2-application-date-trigger" type="button" aria-haspopup="dialog"
                aria-invalid={invalid || undefined} aria-describedby={describedBy} onClick={open}>
                <span data-placeholder={!value || undefined}>{value ? `${day}/${month}/${year} · ${time.slice(0, 5)}` : 'Chọn ngày và giờ'}</span>
                <CalendarDays size={17} aria-hidden="true" />
            </button>
            {picker && createPortal(
                <V2Modal title={label.replace(/\s*\*$/, '')} className="v2-application-date-dialog" onClose={close}
                    footer={<>
                        {value && <button type="button" className="v2-button v2-application-date-clear" onClick={() => { onChange(''); close(); }}>Xóa thời gian</button>}
                        <button type="button" className="v2-button" onClick={close}>Hủy</button>
                        <button type="button" className="v2-button v2-button--primary"
                            disabled={!picker.date || !picker.hour || !picker.minute} onClick={apply}>Áp dụng</button>
                    </>}>
                    <div className="v2-application-date-month">
                        <button type="button" aria-label="Tháng trước" onClick={() => moveMonth(calendarYear, monthIndex - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
                        <div className="v2-application-date-month-label">
                            <strong aria-live="polite">{calendarMonth.format(picker.month)}</strong>
                            <select aria-label="Năm" value={calendarYear} onChange={event => selectYear(Number(event.target.value))}>
                                {years.map(year => <option key={year}>{year}</option>)}
                            </select>
                        </div>
                        <button type="button" aria-label="Tháng sau" onClick={() => moveMonth(calendarYear, monthIndex + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
                    </div>
                    <div className="v2-application-date-grid" role="group" aria-label="Chọn ngày">
                        {weekdays.map(label => <span key={label} aria-hidden="true">{label}</span>)}
                        {days.map((day, index) => {
                            const key = day.toISOString().slice(0, 10);
                            return <button key={key} type="button" aria-label={calendarDay.format(day)}
                                aria-current={key === picker.today ? 'date' : undefined} aria-pressed={key === picker.date}
                                style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
                                onClick={() => change({ date: key })}>{day.getUTCDate()}</button>;
                        })}
                    </div>
                    <fieldset className="v2-application-date-clock">
                        <legend>Giờ Việt Nam (UTC+7)</legend>
                        <div>
                            <label htmlFor={`${id}-hour`}>Giờ</label>
                            <select id={`${id}-hour`} value={picker.hour} onChange={event => change({ hour: event.target.value })}>
                                <option value="" disabled>Chọn giờ</option>
                                {hours.map(hour => <option key={hour}>{hour}</option>)}
                            </select>
                        </div>
                        <div>
                            <label htmlFor={`${id}-minute`}>Phút</label>
                            <select id={`${id}-minute`} value={picker.minute} onChange={event => change({ minute: event.target.value })}>
                                <option value="" disabled>Chọn phút</option>
                                {minutes.map(minute => <option key={minute}>{minute}</option>)}
                            </select>
                        </div>
                    </fieldset>
                </V2Modal>, document.body)}
        </>
    );
}

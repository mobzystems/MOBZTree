// Internal helpers
const pad = (value: number, length: number) => value.toString().padStart(length, '0');
const p2 = (value: number) => pad(value, 2);
const p4 = (value: number) => pad(value, 4);

export class Duration {
  public totalSeconds: number;

  public constructor(public hours: number, public minutes: number, public seconds: number) {
    this.totalSeconds = seconds + minutes * 60 + 60 * 60 * hours;
  }

  public static fromSeconds = (seconds: number): Duration => {
    if (seconds < 0)
      seconds = -seconds;
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const second = seconds % 60;
    return new Duration(hours, minutes, second);
  }

  public static fromDates = (begin: Date, end: Date): Duration => Duration.fromSeconds(Math.floor(Math.abs((end.valueOf() - begin.valueOf()) / 1000)));

  public toIsoString = () => {
    if (this.hours > 23) {
      const h = this.hours % 24;
      const days = Math.floor(this.hours / 24);

      return days.toString() + 'd, ' + p2(h) + ':' + p2(this.minutes) + ':' + p2(this.seconds);
    } else
      return p2(this.hours) + ':' + p2(this.minutes) + ':' + p2(this.seconds);
  }

  public toHmsString = (short: boolean = true) => {
    const hms = () => {
      if (this.hours > 23) {
        const h = this.hours % 24;
        const days = Math.floor(this.hours / 24);

        return days.toString() + 'd, ' + p2(h) + 'h, ' + p2(this.minutes) + 'm, ' + p2(this.seconds) + 's';
      } else if (short) {
        if (this.hours !== 0)
          return this.hours.toString() + 'h, ' + p2(this.minutes) + 'm, ' + p2(this.seconds) + 's';
        else if (this.minutes !== 0)
          return this.minutes.toString() + 'm, ' + p2(this.seconds) + 's';
        else
          return this.seconds.toString() + 's';
      } else {
        return this.hours.toString() + 'h, ' + p2(this.minutes) + 'm, ' + p2(this.seconds) + 's';
      }
    }

    let s = hms();
    if (short) {
      if (s.endsWith(', 00s')) {
        s = s.substring(0, s.length - 5);
        if (s.endsWith(', 00m'))
          s = s.substring(0, s.length - 5);
          if (s.endsWith(', 00h'))
            s = s.substring(0, s.length - 5);
      }
    }

    return s;
  }
}

export default class DateTime {
  private _date: Date;

  static fromDate = (date: Date): DateTime => new DateTime(date.valueOf());
  static fromIsoDateString = (ymd: string) => new DateTime(Date.UTC(parseInt(ymd.substring(0, 4)), parseInt(ymd.substring(5, 7)) - 1, parseInt(ymd.substring(8, 10))));
  static fromIsoTimeString = (hms: string) => new DateTime(Date.UTC(0, 0, 0, parseInt(hms.substring(0, 2)), parseInt(hms.substring(3, 5)), parseInt(hms.substring(6, 8))));
  static fromIsoDateTimeString = (iso: string) => new DateTime(Date.UTC(parseInt(iso.substring(0, 4)), parseInt(iso.substring(5, 7)) - 1, parseInt(iso.substring(8, 10)), parseInt(iso.substring(11, 13)), parseInt(iso.substring(14, 16)), parseInt(iso.substring(17, 19))));

  public toUtc = () => new DateTime(Date.UTC(this._date.getUTCFullYear(), this._date.getUTCMonth(), this._date.getUTCDate(), this._date.getUTCHours(), this._date.getUTCMinutes(), this._date.getUTCSeconds()));
  public static utcNow = () => DateTime.fromDate(new Date()).toUtc();

  constructor(init: number | Date | string) {
    if (typeof(init) === 'string')
      this._date = new Date(Date.parse(init));
    else if (typeof(init) === 'number')
      this._date = new Date(init);
    else 
      this._date = init;
  }

  // Convert to a "normal" date
  public toDate = () => this._date;

  public toIsoDateString = () => p4(this._date.getFullYear()) + '-' + p2(this._date.getMonth() + 1) + '-' + p2(this._date.getDate());
  public toIsoTimeString = () => p2(this._date.getHours()) + ':' + p2(this._date.getMinutes()) + ':' + p2(this._date.getSeconds());
  public toIsoDateTimeString = () => this.toIsoDateString() + ' ' + this.toIsoTimeString();

  public duration = (init?: Date | string) => {
    if (typeof(init) === 'string')
      return Duration.fromDates(this.toDate(), new Date(init));
    else
      return Duration.fromDates(this.toDate(), init ?? new Date());
  }
}
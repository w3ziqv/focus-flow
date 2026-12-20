import type { Lang } from '../../domain/language'

interface SettingsCopy {
  landscape: string
  notificationsUnavailable: string
  keyInUse: string
  singleKey: string
  exportFailed: string
  importTooLarge: string
  accountChanged: string
  restoreWarning: string
  webhookPrivacy: string
}

export const settingsCopy: Record<Lang, SettingsCopy> = {
  pl: {
    landscape: 'Pokaż krajobraz w tle timera',
    notificationsUnavailable: 'Powiadomienia są niedostępne na tym urządzeniu.',
    keyInUse: 'Ten klawisz jest już zajęty. Wybierz inny.',
    singleKey: 'Naciśnij jedną literę, cyfrę, spację lub znak.',
    exportFailed: 'Nie udało się utworzyć pliku. Spróbuj ponownie.',
    importTooLarge: 'Kopia zapasowa jest za duża, aby ją otworzyć na tym urządzeniu.',
    accountChanged: 'Konto się zmieniło. Sprawdź konto i ponownie wybierz kopię zapasową.',
    restoreWarning: 'Przywrócenie kopii zastąpi dane na tym urządzeniu. Najpierw pobierz aktualną kopię.',
    webhookPrivacy: 'Do tego adresu trafią też nazwy zadań i listy kroków.',
  },
  en: {
    landscape: 'Show landscape behind the timer',
    notificationsUnavailable: 'Notifications are unavailable on this device.',
    keyInUse: 'That key is already in use. Choose another.',
    singleKey: 'Press a single letter, number, space or symbol.',
    exportFailed: 'Could not create the file. Try again.',
    importTooLarge: 'This backup is too large to open on this device.',
    accountChanged: 'The account changed. Check your account and select the backup again.',
    restoreWarning: 'Restoring a backup replaces data on this device. Download a current copy first.',
    webhookPrivacy: 'This address will also receive task names and checklists.',
  },
  es: {
    landscape: 'Mostrar un paisaje detrás del temporizador',
    notificationsUnavailable: 'Las notificaciones no están disponibles en este dispositivo.',
    keyInUse: 'Esta tecla ya está en uso. Elige otra.',
    singleKey: 'Pulsa una sola letra, cifra, espacio o símbolo.',
    exportFailed: 'No se pudo crear el archivo. Vuelve a intentarlo.',
    importTooLarge: 'La copia de seguridad es demasiado grande para abrirla en este dispositivo.',
    accountChanged: 'La cuenta ha cambiado. Comprueba tu cuenta y vuelve a elegir la copia de seguridad.',
    restoreWarning: 'Al restaurar una copia se sustituyen los datos de este dispositivo. Descarga primero una copia actual.',
    webhookPrivacy: 'Esta dirección también recibirá los nombres de las tareas y las listas de pasos.',
  },
  zh: {
    landscape: '在计时器背景中显示风景',
    notificationsUnavailable: '此设备无法使用通知。',
    keyInUse: '这个按键已被占用，请选择其他按键。',
    singleKey: '请按单个字母、数字、空格或符号键。',
    exportFailed: '无法创建文件，请重试。',
    importTooLarge: '备份文件过大，无法在此设备上打开。',
    accountChanged: '账号已更改。请确认当前账号，然后重新选择备份。',
    restoreWarning: '恢复备份会替换此设备上的数据。请先下载当前数据的备份。',
    webhookPrivacy: '此地址也会收到任务名称和步骤清单。',
  },
}

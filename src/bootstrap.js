if (['www.guangyapan.com', 'guangyapan.com'].includes(location.hostname)) {
    const device = page.navigator;
    const mobile =
        device?.userAgentData?.mobile ||
        /Android|iPhone|iPad|iPod|Mobile/i.test(device?.userAgent || '') ||
        (device?.platform === 'MacIntel' && device.maxTouchPoints > 1);
    if (!mobile) {
        installHooks();
        ready(() => initMergedMedia());
    }
}

export const en = {
  translation: {
    // App
    appTitle: 'EV Charging Planner',
    logoAlt: 'EV Charging Logo',

    // Common
    common: {
      settings: 'Settings',
      done: 'Done',
      cancel: 'Cancel',
      save: 'Save',
      delete: 'Delete',
      close: 'Close',
      loading: 'Loading...',
      refresh: 'Refresh',
      about: 'About',
      expandSettings: 'Expand settings',
      collapseSettings: 'Collapse settings',
    },

    // Input form
    input: {
      chargingSettings: 'Charging Settings',
      startPercent: 'Start %',
      endPercent: 'End %',
      batterySize: 'Battery Size (kWh)',
      chargingPower: 'Charging Power',
      earliestStart: 'Earliest Start',
      latestEnd: 'Latest End',
      setToNow: 'Set to now',
      showVehicleSettings: 'Show vehicle settings',
      hideVehicleSettings: 'Hide vehicle settings',
      vehicleSettingsSummary: '{{batterySize}} kWh · {{chargingSpeed}} kW',
      increase: 'Increase',
      decrease: 'Decrease',
    },

    // Results
    results: {
      chargingPlan: 'Charging Plan',
      noResult: 'No result to display.',
      noChargeNeeded: 'No charging needed. The battery is already at or above the selected target.',
      start: 'Start',
      end: 'End',
      duration: 'Duration',
      energy: 'Energy',
      estCost: 'Est. Cost',
      spotPrice: 'Spot price {{area}}',
      energyBreakdown: 'Energy breakdown',
      toBattery: '{{amount}} kWh to battery',
      chargingLoss: '+{{percent}}% charging loss',
      fromGrid: '= {{amount}} kWh from grid',
      costBreakdown: 'Cost breakdown',
      spotPortion: 'Spot price: {{amount}} DKK',
      supplierSurchargePortion: 'Supplier surcharge: {{amount}} DKK',
      tariffsPortion: 'Tariffs: {{amount}} DKK',
      totalCost: '= {{amount}} DKK',
      avgPrice: 'Avg. Price',
    },

    // Result errors
    errors: {
      enterParameters: 'Enter charging parameters to calculate.',
      notEnoughTime: 'Not enough time. Charging requires {{required}}, but only {{available}} available in the selected window.',
      noPriceData: 'No price data available for the selected time window.',
      windowTooShort: 'The time window is too short.',
      noPriceDataYet: 'No price data available yet. Prices for tomorrow are usually published around 13:00.',
      endGreaterThanStart: 'End percentage must be greater than start percentage.',
      positiveValues: 'Battery size and charging speed must be positive.',
      unableToCalculate: 'Unable to calculate optimal charging window.',
      incompleteData: 'No price data available for this time window. Prices are only available until {{time}}. Try selecting an earlier end time.',
      pricingUnavailable: 'Pricing data unavailable',
      pricingUnavailableDetail: 'Could not load prices for the selected product. Try selecting a different supplier or product.',
      openSettings: 'Open Settings',
      somethingWentWrong: 'Something went wrong',
      technicalDetails: 'Technical details',
      tryAgain: 'Try again',
    },

    // Warnings
    warnings: {
      partialData: 'Price data is only available until {{time}}. The charging window is constrained to this period.',
    },

    // Settings dialog
    settings: {
      title: 'Settings',
      closeButton: 'Close settings',
      tabs: {
        cars: 'Cars',
        electricity: 'Electricity',
        sync: 'Sync',
        app: 'App',
      },
      clearSettings: 'Clear Settings',
      app: {
        title: 'App Preferences',
      },
      language: {
        title: 'Language',
        english: 'English',
        danish: 'Dansk',
      },
      dataSource: {
        title: 'Data Source',
        live: 'Live data from',
        mock: 'Using mock data (development mode)',
      },
      cache: {
        title: 'Cache',
        description: 'Cached price data is refreshed automatically.',
        lastSync: 'Last sync: {{time}}.',
        clearButton: 'Clear Price Cache',
        cleared: 'Cache cleared!',
      },
      defaults: {
        title: 'Default Time Window',
        earliestStart: 'Earliest Start',
        latestEnd: 'Latest End',
        now: 'Now',
        specificTime: 'Specific time',
        description: 'These defaults are used when the app opens',
      },
    },

    // Supplier section
    supplier: {
      title: 'Grid Operator (Netselskab)',
      placeholder: 'Enter postal code (e.g., 2100)',
      useMyLocation: 'Use my location',
      usingGps: 'Using GPS location',
      lookingUp: 'Looking up grid operators...',
      notFound: 'No grid operator found',
      notFoundForPostal: 'No grid operator found for postal code {{code}}',
      notFoundAtLocation: 'No grid operator found at your location',
      westDenmark: 'West Denmark',
      eastDenmark: 'East Denmark',
      invalidNumber: 'Enter a valid number',
      postalCodeRange: 'Danish postal codes are 1000-9999',
      geolocationNotSupported: 'Geolocation is not supported by your browser',
      locationDenied: 'Location access was denied',
      locationUnavailable: 'Location information is unavailable',
      locationTimeout: 'Location request timed out',
      unknownError: 'An unknown error occurred',
    },

    // Company section
    company: {
      title: 'Electricity Supplier (Elselskab)',
      loadingSuppliers: 'Loading suppliers...',
      searchPlaceholder: 'Search or select supplier',
      productCount_one: '{{count}} product',
      productCount_other: '{{count}} products',
    },

    // Aggregation section
    aggregation: {
      title: 'Advanced',
      useHourly: 'Use 1-hour aggregation',
      using: 'using',
      selectMethod: 'Select method',
      hourlyDescription: 'Aggregating to hourly using {{method}}',
      quarterHourDescription: 'Showing prices at original 15-minute resolution',
      methods: {
        mean: {
          label: 'Mean',
          description: 'Average of values in interval',
        },
        min: {
          label: 'Minimum',
          description: 'Lowest value in interval',
        },
        max: {
          label: 'Maximum',
          description: 'Highest value in interval',
        },
      },
    },

    // Cars
    cars: {
      noCarSaved: 'No car saved',
      addCar: 'Add Car',
      selectCar: 'Select car',
      carDetails: '{{name}} · {{batterySize}} kWh · {{maxPower}} kW',
      carName: 'Car name',
      editCar: 'Edit car',
      deleteCar: 'Delete car',
      saveCar: 'Save car',
      carCount_one: '{{count}} car',
      carCount_other: '{{count}} cars',
    },

    // Delete car dialog
    deleteCar: {
      title: 'Delete Car',
      confirmMessage: 'Are you sure you want to delete <strong>{{name}}</strong>?',
      warning: 'This action cannot be undone.',
    },

    // Time window
    time: {
      earliestStart: 'Earliest Start',
      latestEnd: 'Latest End',
      setToNow: 'Set to now',
      today: 'Today',
      tomorrow: 'Tomorrow',
    },

    // About dialog
    about: {
      about: 'About',
      title: 'About EV Charging Planner',
      description: 'A simple tool to help EV owners find the cheapest time to charge their electric vehicle based on hourly electricity prices.',
      builtWith: 'Built with',
      builtWithDescription: 'Built with help from <claude>Claude</claude> and <codex>OpenAI Codex</codex>.',
      dataSource: 'Data Source',
      dataSourceDescription: 'Electricity prices provided by',
      usingMockData: 'Using mock data',
      openSource: 'Open Source',
      openSourceDescription: 'This project is open source.',
      viewOnGitHub: 'View on GitHub',
      cache: 'Cache',
      clearPriceCache: 'Clear price cache',
      cacheCleared: 'Cache cleared!',
      madeWith: 'Made with',
      inDenmark: 'in Denmark',
      version: 'Version {{version}}',
      copyright: '© {{year}} Morten Holt',
    },

    // Price area toggle
    priceArea: {
      westDenmark: 'West Denmark',
      eastDenmark: 'East Denmark',
    },


    // Pull to refresh
    pullToRefresh: {
      refreshing: 'Refreshing...',
      release: 'Release to refresh',
      pull: 'Pull to refresh',
    },

    // Price timeline
    priceTimeline: {
      dataProvidedBy: 'Data provided by',
      lastUpdated: 'Updated {{time}}',
      lessThan: '< {{price}}',
      range: '{{min}} - {{max}}',
      moreThan: '> {{price}}',
      unit: 'DKK/kWh',
    },

    // Selected hour detail
    selectedHour: {
      spotPrice: 'Spot price',
      supplierSurcharge: 'Supplier surcharge',
      transmission: 'Transmission',
      distribution: 'Distribution',
      tax: 'Tax',
      oneHour: '1 hour',
      minutes: '{{minutes}} min',
      costFor: 'Cost for {{duration}} @ {{power}} kW: {{cost}} DKK',
      chargingPortion: 'Charging portion ({{minutes}} min): {{cost}} DKK',
      charging: 'Charging',
      chargingRange: 'Charging {{start}} - {{end}}',
    },

    // Sync panel
    sync: {
      export: 'Export',
      import: 'Import',
      noDataToExport: 'No data to export. Add a car or configure settings first.',
      generating: 'Generating...',
      includeElectricity: 'Include electricity settings',
      qrCode: 'QR Code',
      link: 'Link',
      code: 'Code',
      scanToImport: 'Scan to import {{summary}}',
      enlargeQr: 'Tap to enlarge QR code',
      tapToClose: 'Tap anywhere to close',
      dataTooLarge: 'Data too large for URL. Use QR Code or Code instead.',
      qrTooLarge: 'Too much data for a QR code. Use the Link or Code instead.',
      exportTooLarge: 'Too much data to export. Leave out the electricity settings or the Škoda access, or export fewer cars.',
      copyLink: 'Copy Link',
      copied: 'Copied!',
      copyCode: 'Copy Code',
      shareLink: 'Share this link to import {{summary}}',
      pasteCode: 'Paste this code to import {{summary}}',
      paste: 'Paste',
      scanQr: 'Scan QR',
      pastePlaceholder: 'Paste a link or code here...',
      importButton: 'Import',
      parseError: 'Could not parse data. Make sure you copied the full code or link.',
    },

    // Import preview dialog
    importPreview: {
      title: 'Import Preview',
      carsFound: 'Cars ({{count}} found)',
      selectAll: 'Select All',
      deselectAll: 'Deselect All',
      duplicate: 'Duplicate',
      importElectricity: 'Import electricity settings',
      gridOperator: 'Grid operator: {{name}} ({{area}})',
      companyProduct: 'Company: {{name}} - {{product}}',
      noDataFound: 'No data found to import.',
      importCount: 'Import ({{count}})',
    },

    // Import result dialog
    importResult: {
      title: 'Import Complete',
      addedCars_one: 'Added {{count}} car: {{names}}',
      addedCars_other: 'Added {{count}} cars: {{names}}',
      skippedDuplicates_one: 'Skipped {{count}} duplicate: {{names}}',
      skippedDuplicates_other: 'Skipped {{count}} duplicates: {{names}}',
      noCarsImported: 'No cars were imported.',
    },

    // QR Scanner
    qrScanner: {
      startCamera: 'Start Camera',
      scanInstructions: 'Point your camera at a QR code to import cars',
      stopCamera: 'Stop Camera',
      permissionDenied: 'Camera permission denied. Please allow camera access to scan QR codes.',
      noCamera: 'No camera found on this device.',
      cameraError: 'Camera error: {{error}}',
      failedToStart: 'Failed to start camera',
    },
    vehicleConnections: {
      title: 'Vehicle Connections',
      description: 'This deployment provides vehicle access automatically. Link your vehicle in the Cars tab.',
      testConnection: 'Test connection',
      connectionOk: 'Connected to the vehicle proxy',
      connectionFailed: 'Could not reach the vehicle proxy',
    },
    // Škoda proxy integration
    skoda: {
      unexpectedError: 'Something went wrong. Try again.',
      vault: {
        title: 'Password Protection',
        description: 'Protect the Škoda access stored in this browser with a password.',
        recommendation: 'Recommended on a shared or family computer. Optional on a personal phone with a screen lock, as the device lock already protects the browser.',
        enable: 'Protect Škoda access with a password',
        password: 'Password',
        confirmPassword: 'Repeat password',
        currentPassword: 'Current password',
        newPassword: 'New password',
        passwordTooShort: 'Use at least {{count}} characters',
        passwordMismatch: 'The passwords do not match',
        wrongPassword: 'Wrong password',
        turnOn: 'Turn on',
        turnOff: 'Turn off protection',
        turnOffDescription: 'Enter your password to store the Škoda access without a password again.',
        statusLocked: 'Protected · locked',
        statusUnlocked: 'Protected · unlocked',
        lock: 'Lock',
        unlock: 'Unlock',
        skip: 'Skip',
        unlockPrompt: 'Enter your password to load live data for {{name}}.',
        unlockSettingsPrompt: 'Enter your password to unlock the Škoda access.',
        unlockToLinkPrompt: 'Enter your password to store the Škoda access for this car.',
        lockedError: 'The Škoda access is locked. Unlock it and try again.',
        autoLock: 'Lock automatically after',
        autoLockMinutes: '{{count}} minutes of inactivity',
        autoLockNever: 'Only when the tab is closed',
        changePassword: 'Change password',
        reset: 'Reset vault',
        resetDescription: 'Forgot your password? Resetting deletes the stored Škoda access. Your cars stay, and you link them again with their Škoda API keys.',
        resetConfirm: 'Delete stored Škoda access',
      },
      link: {
        title: 'Škoda',
        vin: 'VIN',
        vinInvalid: 'A VIN has 17 letters and digits (no I, O or Q)',
        apiKey: 'Škoda API key',
        apiKeyHint: 'Create a key for this car in the MyŠkoda app. It is exchanged for an access token and never stored.',
        link: 'Link to Škoda',
        relink: 'Link again',
        unlink: 'Unlink',
        unlinkHint: 'To fully revoke access, also delete the API key in the MyŠkoda app.',
        status: {
          linked: 'Linked · access until {{date}}',
          expiring: 'Access expires {{date}} · link again with a new key soon',
          expired: 'Access expired {{date}} · link again with a new key',
          locked: 'Linked · unlock to load data',
          relink: 'Access no longer works · link again',
        },
        errors: {
          invalidApiKey: 'The API key is not valid for this VIN',
          keyRevoked: 'This API key was revoked. Create a new key in the MyŠkoda app.',
          vehicleAccessDenied: 'The API key does not give access to this car',
          vehicleNotFound: 'No car with this VIN was found',
          upstreamUnavailable: 'Škoda is not responding right now. Try again later.',
          invalidRequest: 'Check the VIN and the API key',
          rateLimited: 'Too many attempts. Try again in a minute.',
          networkError: 'Could not reach the Škoda proxy',
          invalidResponse: 'The Škoda proxy sent an unexpected answer',
          generic: 'Linking failed ({{status}})',
        },
      },
      vehicle: {
        loading: 'Loading data from your Škoda…',
        summary: '{{soc}} % · {{range}} km',
        summaryNoRange: '{{soc}} %',
        chargeLimit: 'Charge limit {{target}} %',
        useInPlan: 'Use Škoda values in plan',
        chargingState: {
          connectCable: 'Connect charging cable',
          charging: 'Charging',
          conserving: 'Maintaining charge',
          ready: 'Ready to charge',
          discharging: 'Discharging',
          interrupted: 'Charging interrupted',
        },
        error: 'Could not load data from your Škoda',
        relink: 'Škoda access no longer works. Link the car again in settings.',
        atChargeLimit: 'Your Škoda is already charged to its charge limit.',
      },
      addCar: {
        title: 'Add Škoda car',
        description: 'Add a car from its VIN and a Škoda API key. The car is linked right away.',
        lookUp: 'Find car',
        checkDetails: 'Linked to {{vin}}. Škoda does not provide the battery size and charging power, so check them before adding the car.',
      },
      sync: {
        includeAccess: 'Include Škoda access',
        unlockToExport: 'Enter your password to include the Škoda access.',
        sealing: 'Encrypting Škoda access…',
        noAccessToExport: 'No Škoda access is available to include. Link the cars again first.',
        exportCode: 'Export code',
        showExportCode: 'Show export code',
        sealFailed: 'Could not encrypt the Škoda access. Try again.',
        exportCodeWarning_one: 'Access for {{count}} car is encrypted with this code. Give the code to the receiver separately, e.g. read it out, never together with the QR code, link or code. Anyone with both can read the battery and charging data until the access expires.',
        exportCodeWarning_other: 'Access for {{count}} cars is encrypted with this code. Give the code to the receiver separately, e.g. read it out, never together with the QR code, link or code. Anyone with both can read the battery and charging data until the access expires.',
        wrongExportCode: 'Wrong export code',
        importTitle: 'Import Škoda access',
        importDescription: 'The imported cars include Škoda access. Enter the export code shown on the device they were exported from.',
        unlockToImportPrompt: 'Enter your password to store the imported Škoda access on this device.',
        importButton: 'Import access',
      },
    },
  },
};

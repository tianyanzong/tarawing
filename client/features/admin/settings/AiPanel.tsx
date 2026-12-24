'use client';

import type { AiAdapter, AiEndpoint } from '@/lib/types';
import { ADAPTER_LABEL, DEFAULT_BASE_URL, PROVIDER_PRESETS } from './aiProviders';
import { moveItem, newId, type SettingsPanelProps } from './shared';

/** The AI providers, in the order they are tried; only a super admin changes them. */
export default function AiPanel({ settings, onChange, isSuper }: SettingsPanelProps & { isSuper: boolean }) {
  function setEndpoint(index: number, patch: Partial<AiEndpoint>) {
    const endpoints = settings.aiMechanism.endpoints.map((endpoint, i) => (
      i === index ? { ...endpoint, ...patch } : endpoint
    ));
    onChange({ ...settings, aiMechanism: { ...settings.aiMechanism, endpoints } });
  }

  function addEndpoint(presetName: string) {
    const preset = PROVIDER_PRESETS.find((item) => item.name === presetName);
    if (!preset) return;
    const endpoint: AiEndpoint = {
      id: newId('aip'),
      ...preset,
      model: '',
      enabled: true,
      order: settings.aiMechanism.endpoints.length,
      apiKey: '',
      hasApiKey: false,
    };
    onChange({
      ...settings,
      aiMechanism: {
        ...settings.aiMechanism,
        endpoints: [...settings.aiMechanism.endpoints, endpoint],
      },
    });
  }

  function moveEndpoint(index: number, delta: number) {
    onChange({
      ...settings,
      aiMechanism: {
        ...settings.aiMechanism,
        endpoints: moveItem(settings.aiMechanism.endpoints, index, delta),
      },
    });
  }

  return (
    <div className="panel settings-panel">
      <div className="settings-section-heading">
        <div>
          <h2 className="panel-title mb-6">AI mechanism</h2>
          <p className="form-note">Providers are tried in this order until one returns a usable report.</p>
          {!isSuper && <p className="form-note">Only a super admin can change the AI providers.</p>}
        </div>
        <div className="form-field">
          <label htmlFor="ai-add-provider">Add provider</label>
          <select id="ai-add-provider" value="" disabled={!isSuper} onChange={(e) => addEndpoint(e.target.value)}>
            <option value="" disabled>Choose a service</option>
            {PROVIDER_PRESETS.map((preset) => <option key={preset.name} value={preset.name}>{preset.name}</option>)}
          </select>
        </div>
      </div>

      <div className="form-field">
        <label>
          <input
            type="checkbox"
            checked={settings.aiMechanism.autoGenerateOnPayment}
            onChange={(e) => onChange({
              ...settings,
              aiMechanism: { ...settings.aiMechanism, autoGenerateOnPayment: e.target.checked },
            })}
            className="check-box"
          />
          Draft with AI after an admin verifies a Deep Insights payment (publishing stays manual)
        </label>
      </div>

      <fieldset className="settings-fieldset settings-list" disabled={!isSuper}>
        {settings.aiMechanism.endpoints.map((endpoint, index) => (
          <div className="settings-list-item" key={endpoint.id}>
            <div className="settings-item-heading">
              <strong>{endpoint.name || `Provider ${index + 1}`}</strong>
              <div className="settings-item-actions">
                <button className="btn btn-ghost btn-compact" onClick={() => moveEndpoint(index, -1)} disabled={index === 0} aria-label={`Move ${endpoint.name} up`}>Up</button>
                <button className="btn btn-ghost btn-compact" onClick={() => moveEndpoint(index, 1)} disabled={index === settings.aiMechanism.endpoints.length - 1} aria-label={`Move ${endpoint.name} down`}>Down</button>
                <button
                  className="btn btn-ghost btn-compact"
                  onClick={() => onChange({
                    ...settings,
                    aiMechanism: {
                      ...settings.aiMechanism,
                      endpoints: settings.aiMechanism.endpoints.filter((_, i) => i !== index),
                    },
                  })}
                >
                  Remove
                </button>
              </div>
            </div>
            <div className="settings-grid">
              <div className="form-field">
                <label htmlFor={`${endpoint.id}-name`}>Provider name</label>
                <input id={`${endpoint.id}-name`} value={endpoint.name} onChange={(e) => setEndpoint(index, { name: e.target.value })} />
              </div>
              <div className="form-field">
                <label htmlFor={`${endpoint.id}-adapter`}>API format</label>
                <select
                  id={`${endpoint.id}-adapter`}
                  value={endpoint.adapter}
                  onChange={(e) => {
                    const adapter = e.target.value as AiAdapter;
                    // A URL the admin typed stays; another format's default does not.
                    const isDefault = !endpoint.baseUrl || endpoint.baseUrl === DEFAULT_BASE_URL[endpoint.adapter];
                    setEndpoint(index, {
                      adapter,
                      baseUrl: isDefault ? DEFAULT_BASE_URL[adapter] : endpoint.baseUrl,
                    });
                  }}
                >
                  {(Object.keys(ADAPTER_LABEL) as AiAdapter[]).map((adapter) => (
                    <option key={adapter} value={adapter}>{ADAPTER_LABEL[adapter]}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor={`${endpoint.id}-model`}>Model</label>
                <input id={`${endpoint.id}-model`} value={endpoint.model} onChange={(e) => setEndpoint(index, { model: e.target.value })} placeholder="Model identifier" />
              </div>
              <div className="form-field">
                <label htmlFor={`${endpoint.id}-base-url`}>Base URL</label>
                <input
                  id={`${endpoint.id}-base-url`}
                  value={endpoint.baseUrl}
                  onChange={(e) => setEndpoint(index, { baseUrl: e.target.value })}
                  placeholder={DEFAULT_BASE_URL[endpoint.adapter] || 'https://provider.example.com/v1'}
                />
              </div>
              <div className="form-field settings-grid-wide">
                <label htmlFor={`${endpoint.id}-key`}>API key replacement for {endpoint.name || 'provider'}</label>
                <input
                  id={`${endpoint.id}-key`}
                  type="password"
                  autoComplete="new-password"
                  value={endpoint.apiKey || ''}
                  onChange={(e) => setEndpoint(index, { apiKey: e.target.value })}
                  placeholder={endpoint.hasApiKey ? 'Configured - enter a new key to replace it' : 'Enter API key'}
                />
              </div>
            </div>
            <label className="settings-check">
              <input type="checkbox" checked={endpoint.enabled} onChange={(e) => setEndpoint(index, { enabled: e.target.checked })} />
              Enabled
            </label>
          </div>
        ))}
        {settings.aiMechanism.endpoints.length === 0 && (
          <p className="form-note">No AI providers configured. Deep Insights will wait for manual admin work.</p>
        )}
      </fieldset>
    </div>
  );
}

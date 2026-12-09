import { Capacitor, CapacitorHttp } from '@capacitor/core';

import { ApiErrorCode, ApiResult } from 'smartbox-types';
import * as notifications from 'src/actions/notifications';
import { getApiBaseUrl } from 'src/config/api-url';
import { history } from 'src/history';
import { currentAppLanguage } from 'src/i18n/app-language';
import { getCachedTenant } from 'src/queries/useGetTenantQuery/tenant-query';
import {
  nativeAccessToken,
  readRefreshToken,
  storeRefreshedSession,
  unlock,
} from 'src/services/biometric-session';
import { store } from 'src/store';
import type { AppDispatch } from 'src/types/app-dispatch';
import {
  isOpaqueApiErrorCode,
  opaqueRequestKey,
  reportOpaqueError,
} from 'src/utils/report-opaque-error';

const getUrl = async () => getApiBaseUrl();

type SuccessHandler<T> = {
  (payload: T): void;
} | null;
type ErrorBody = {
  form_errors?: unknown;
  result?: unknown;
  statusCode?: number;
  error_code?: string;
  payload?: unknown;
};
type ErrorHandler = {
  (data: ErrorBody): boolean | void;
} | null;
type StatusBody = { statusCode?: number };

let webRefresh: Promise<boolean> | null = null;

const refreshWebSession = (requestUrl: string): Promise<boolean> => {
  const path = requestUrl.split('?')[0];
  if (
    path === 'auth/refresh' ||
    path === 'auth/login' ||
    path === 'auth/social-login'
  ) {
    return Promise.resolve(false);
  }
  if (!webRefresh) {
    const refresh = Capacitor.isNativePlatform()
      ? refreshNativeSession()
      : postWebRefresh();
    webRefresh = refresh.finally(() => {
      webRefresh = null;
    });
  }
  return webRefresh;
};

const withNativeAuth = async (headers: { [key: string]: string }) => {
  if (!Capacitor.isNativePlatform()) return;
  const token = await nativeAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
};

const refreshNativeSession = async () => {
  if (!(await unlock())) return false;
  const refreshToken = await readRefreshToken();
  if (!refreshToken) return false;
  try {
    if (!ApiService.url) await ApiService.setUrl();
    const headers: { [key: string]: string } = {
      'Content-Type': 'application/json',
    };
    ApiService.withLanguage(headers);
    const response = await fetch(
      ApiService.wrapUrlWithTenant(
        `${ApiService.url}auth/refresh?source=mobile`,
      ),
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ refreshToken }),
      },
    );
    const data = await response.json();
    if (data?.result !== ApiResult.ok) return false;
    return storeRefreshedSession(data.payload);
  } catch {
    return false;
  }
};

const postWebRefresh = async () => {
  try {
    if (!ApiService.url) await ApiService.setUrl();
    const headers: { [key: string]: string } = {
      'Content-Type': 'application/json',
    };
    ApiService.withLanguage(headers);
    const response = await fetch(
      ApiService.wrapUrlWithTenant(`${ApiService.url}auth/refresh`),
      {
        method: 'POST',
        headers,
        credentials: 'include',
        body: '{}',
      },
    );
    const data = await response.json();
    return data?.result === ApiResult.ok;
  } catch {
    return false;
  }
};

const reportGenericApiFailure = (
  reason: string,
  method: string,
  url: string,
  details: {
    status?: number;
    contentType?: string | null;
    body?: unknown;
    error?: unknown;
    action?: string;
  },
) => {
  reportOpaqueError({
    reason,
    error: details.error,
    fingerprint: [reason, method.toUpperCase(), opaqueRequestKey(url)],
    extra: {
      method,
      url,
      status: details.status,
      contentType: details.contentType,
      body: details.body,
      action: details.action,
      platform: Capacitor.getPlatform(),
      native: Capacitor.isNativePlatform(),
      errorCode:
        details.body && typeof details.body === 'object'
          ? (details.body as { error_code?: unknown }).error_code
          : undefined,
    },
  });
};

const handleUnauthorized = async () => {
  // queryClient.setQueryData(['my-details'], null);
  // queryClient.invalidateQueries({ queryKey: ['tenant'] });
  // store.dispatch(clearUserSession());
  // store.dispatch(order.clearOrder());
  // if (Capacitor.isNativePlatform()) {
  //   await Preferences.clear();
  // }
};

export default class ApiService {
  static url = '';

  static setUrl = async () => {
    this.url = await getUrl();
  };

  static settleCookieEpoch = async () => {
    if (Capacitor.isNativePlatform()) return;
    try {
      if (!this.url) await this.setUrl();
      await fetch(`${this.url}auth/cookie-epoch`, { credentials: 'include' });
    } catch {
      // A failed wipe must not keep the app from opening.
    }
  };

  static withLanguage = (headers: { [key: string]: string }) => {
    headers.lang = currentAppLanguage();
    return headers;
  };

  static wrapUrlWithTenant = (url: string) => {
    const tenantIdentifier = getCachedTenant()?.identifier;

    if (!tenantIdentifier) return url;

    if (url.includes('?')) return `${url}&tenantId=${tenantIdentifier}`;
    return `${url}?tenantId=${tenantIdentifier}`;
  };

  static call = async <R = unknown>(
    dispatch: AppDispatch,
    method: string,
    successAction: string,
    failedAction: string,
    successCb: SuccessHandler<R>,
    failedCb: ErrorHandler,
    url: string,
    loadingAction = 'LOADING',
    requestData?: object,
    retried = false,
  ): Promise<void> => {
    dispatch({ type: loadingAction, payload: true });

    const headers: {
      [key: string]: string;
    } =
      requestData && requestData instanceof FormData
        ? {}
        : {
            'Content-Type': 'application/json',
          };

    await withNativeAuth(headers);
    ApiService.withLanguage(headers);

    const wrappedUrl = ApiService.wrapUrlWithTenant(url);
    const requestUrl = `${ApiService.url}${wrappedUrl}`;

    let response: Response | undefined;
    let raw = '';
    try {
      response = await fetch(requestUrl, {
        method,
        headers,
        credentials: !Capacitor.isNativePlatform() ? 'include' : undefined,
        body:
          requestData && requestData instanceof FormData
            ? requestData
            : JSON.stringify(requestData),
      });

      raw = await response.text();
      const data = JSON.parse(raw);

      switch (data.result) {
        case ApiResult.ok:
          dispatch({ type: successAction, payload: data.payload });
          if (successCb) successCb(data.payload);
          setTimeout(
            () => dispatch({ type: loadingAction, payload: false }),
            200,
          );
          break;
        case ApiResult.error:
          // @TODO: optional 404 handling
          if (data.error_code === ApiErrorCode.NoSuchObjectWithThisId) {
            history.push('/');
          } else {
            if (isOpaqueApiErrorCode(data.error_code)) {
              reportGenericApiFailure('api-other-error', method, requestUrl, {
                status: response.status,
                contentType: response.headers.get('content-type'),
                body: data,
                action: failedAction,
              });
            }
            dispatch({ type: failedAction, payload: data.result });
            const errorHandled = failedCb ? failedCb(data) === true : false;
            if (!errorHandled) {
              dispatch(notifications.errorNotification(data.error_code));
            }
            setTimeout(
              () => dispatch({ type: loadingAction, payload: false }),
              200,
            );
          }
          break;
        default:
          if (ApiService.is404(data)) {
            history.push('/');
          } else if (ApiService.is401(data)) {
            if (!retried && (await refreshWebSession(url))) {
              return ApiService.call(
                dispatch,
                method,
                successAction,
                failedAction,
                successCb,
                failedCb,
                url,
                loadingAction,
                requestData,
                true,
              );
            }
            await handleUnauthorized();
            setTimeout(
              () => dispatch({ type: loadingAction, payload: false }),
              200,
            );
          } else if (ApiService.is502(data)) {
            history.push('/');
          } else {
            reportGenericApiFailure(
              'api-unexpected-response',
              method,
              requestUrl,
              {
                status: response.status,
                contentType: response.headers.get('content-type'),
                body: data,
                action: failedAction,
              },
            );
            dispatch({ type: failedAction, payload: ApiErrorCode.OtherError });
            dispatch(notifications.errorNotification(ApiErrorCode.OtherError));
            setTimeout(
              () => dispatch({ type: loadingAction, payload: false }),
              200,
            );
          }
      }
    } catch (error) {
      reportGenericApiFailure('api-exception', method, requestUrl, {
        status: response?.status,
        contentType: response?.headers.get('content-type'),
        body: raw,
        error,
        action: failedAction,
      });
      dispatch(notifications.errorNotification(ApiErrorCode.OtherError));
      dispatch({ type: failedAction, payload: ApiErrorCode.OtherError });
      // if (SessionService.isUserSet()) dispatch(auth.clearUserSession());
      // dispatch({ type: loadingAction, payload: false });
      // history.push('/404');
    }
  };

  static callFetch = async <R = unknown>(
    method: string,
    url: string,
    successCb?: ((payload: R) => void) | null,
    failedCb?: ((data: ErrorBody) => boolean | void) | null,
    requestData?: object,
    throwError?: boolean,
    muteNotification?: boolean,
    retried = false,
  ): Promise<R | undefined> => {

    const headers: {
      [key: string]: string;
    } =
      requestData && requestData instanceof FormData
        ? {}
        : {
            'Content-Type': 'application/json',
          };
    await withNativeAuth(headers);
    ApiService.withLanguage(headers);

    const wrappedUrl = ApiService.wrapUrlWithTenant(url);
    const requestUrl = `${ApiService.url}${wrappedUrl}`;
    let response: Response | undefined;
    let raw = '';
    let passthrough = false;
    try {
      response = await fetch(requestUrl, {
        method,
        headers,
        credentials: !Capacitor.isNativePlatform() ? 'include' : undefined,
        body:
          requestData && requestData instanceof FormData
            ? requestData
            : JSON.stringify(requestData),
      });

      raw = await response.text();
      const data = JSON.parse(raw);

      switch (data.result) {
        case ApiResult.ok:
          if (successCb) successCb(data.payload);
          return data.payload as R;
        case ApiResult.error:
          if (isOpaqueApiErrorCode(data.error_code)) {
            reportGenericApiFailure('api-other-error', method, requestUrl, {
              status: response.status,
              contentType: response.headers.get('content-type'),
              body: data,
            });
          }
          if (failedCb) failedCb(data);
          if (!muteNotification)
            store.dispatch(notifications.errorNotification(data.error_code));
          if (throwError) {
            passthrough = true;
            throw new Error(String(data.error_code));
          }
          break;
        default:
          if (ApiService.is401(data)) {
            if (!retried && (await refreshWebSession(url))) {
              return ApiService.callFetch<R>(
                method,
                url,
                successCb,
                failedCb,
                requestData,
                throwError,
                muteNotification,
                true,
              );
            }
            await handleUnauthorized();
          } else {
            if (isOpaqueApiErrorCode(data.error_code)) {
              reportGenericApiFailure(
                'api-unexpected-response',
                method,
                requestUrl,
                {
                  status: response.status,
                  contentType: response.headers.get('content-type'),
                  body: data,
                },
              );
            }
            if (!muteNotification)
              store.dispatch(notifications.errorNotification(data.error_code));
          }
      }
    } catch (error) {
      if (!passthrough) {
        reportGenericApiFailure('api-exception', method, requestUrl, {
          status: response?.status,
          contentType: response?.headers.get('content-type'),
          body: raw,
          error,
        });
        if (!muteNotification && !throwError)
          store.dispatch(
            notifications.errorNotification(ApiErrorCode.OtherError),
          );
      }
      if (throwError) throw error;
    }
  };

  static simpleFetch = async (
    method: string,
    url: string,
    retried = false,
  ): Promise<Response> => {
    const headers: {
      [key: string]: string;
    } = {
      'Content-Type': 'application/json',
    };

    await withNativeAuth(headers);
    ApiService.withLanguage(headers);

    const wrappedUrl = ApiService.wrapUrlWithTenant(url);

    const response = await fetch(wrappedUrl, {
      method,
      headers,
      credentials: !Capacitor.isNativePlatform() ? 'include' : undefined,
    });

    if (
      response.status === 401 &&
      !retried &&
      (await refreshWebSession(url))
    ) {
      return ApiService.simpleFetch(method, url, true);
    }

    return response;
  };

  static loadForm = async (url: string) => {
    const payload = await ApiService.callFetch<{ form: string }>('GET', url);
    if (!payload) return {};
    return JSON.parse(payload.form);
  };

  static sendForm = (
    url: string,
    values: object,
    method = 'POST',
    successCb?: (payload: unknown) => void,
    failedCb?: (data: ErrorBody) => void,
  ): Promise<void> => {
    return new Promise<unknown>((resolve, reject) => {
      void ApiService.callFetch(
        method,
        url,
        (payload: unknown) => {
          if (successCb) successCb(payload);

          resolve(payload);
        },
        (data: ErrorBody) => {
          if (data.form_errors) {
            resolve(data);
          } else {
            if (failedCb) failedCb(data);
            reject(data.result);
          }
        },
        values,
      ).catch(reject);
    }) as Promise<void>;
  };

  static is401 = (response: StatusBody) => response.statusCode === 401;

  static is404 = (response: StatusBody) => response.statusCode === 404;

  static is502 = (response: StatusBody) => response.statusCode === 502;

  static post = async <R = unknown>(
    dispatch: AppDispatch,
    successAction: string,
    failedAction: string,
    successCb: SuccessHandler<R>,
    failedCb: ErrorHandler,
    url: string,
    loadingAction = 'LOADING',
    requestData: object,
  ) => {
    await ApiService.call(
      dispatch,
      'POST',
      successAction,
      failedAction,
      successCb,
      failedCb,
      url,
      loadingAction,
      requestData,
    );
  };

  static patch = async <R = unknown>(
    dispatch: AppDispatch,
    successAction: string,
    failedAction: string,
    successCb: SuccessHandler<R>,
    failedCb: ErrorHandler,
    url: string,
    loadingAction = 'LOADING',
    requestData?: object,
  ) => {
    await ApiService.call(
      dispatch,
      'PATCH',
      successAction,
      failedAction,
      successCb,
      failedCb,
      url,
      loadingAction,
      requestData,
    );
  };

  static get = async <R = unknown>(
    dispatch: AppDispatch,
    successAction: string,
    failedAction: string,
    successCb: SuccessHandler<R>,
    failedCb: ErrorHandler,
    url: string,
    loadingAction = 'LOADING',
    requestData?: object,
  ) => {
    await ApiService.call(
      dispatch,
      'GET',
      successAction,
      failedAction,
      successCb,
      failedCb,
      url,
      loadingAction,
      requestData,
    );
  };

  static delete = async <R = unknown>(
    dispatch: AppDispatch,
    successAction: string,
    failedAction: string,
    successCb: SuccessHandler<R>,
    failedCb: ErrorHandler,
    url: string,
    loadingAction = 'LOADING',
  ) => {
    await ApiService.call(
      dispatch,
      'DELETE',
      successAction,
      failedAction,
      successCb,
      failedCb,
      url,
      loadingAction,
    );
  };

  static sendForFile = async (
    method: string,
    url: string,
    data?: object,
    excludeApiURL = false,
    retried = false,
  ): Promise<{ filename: string; data: string; contentType?: string }> => {
    const headers: {
      [key: string]: string;
    } = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/plain, */*',
    };

    await withNativeAuth(headers);
    ApiService.withLanguage(headers);

    const capacitorMethod = data ? CapacitorHttp.post : CapacitorHttp.get;

    const wrappedUrl = excludeApiURL
      ? url
      : `${ApiService.url}${ApiService.wrapUrlWithTenant(url)}`;

    const response = await capacitorMethod({
      headers,
      url: wrappedUrl,
      responseType: 'blob',
      data: data ? data : undefined,
      webFetchExtra: {
        credentials: !Capacitor.isNativePlatform() ? 'include' : undefined,
      },
    });

    if (response.status === 401 && !retried && (await refreshWebSession(url))) {
      return ApiService.sendForFile(method, url, data, excludeApiURL, true);
    }

    const received = response.data;

    const filename =
      response.headers['Filename'] || response.headers['filename'];

    return {
      filename,
      data: received,
      contentType: response.headers['Content-Type'] || response.headers['content-type'],
    };
  };
}

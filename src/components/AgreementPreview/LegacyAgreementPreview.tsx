import { Capacitor } from '@capacitor/core';
import React, { useMemo, useState } from 'react';
import styled from 'styled-components';

import { Alert } from 'src/components/Common';
import { ButtonsContainer } from 'src/components/Layout';
import { Button } from 'src/components/ui';
import { SearchZoomIn } from 'src/icons';
import ApiService from 'src/services/api-service';
import type { AgreementTemplateInput } from 'src/utils/agreement-template-query';
import {
  buildLegacyAgreementPath,
  buildLegacyAgreementUrl,
} from 'src/utils/agreement-template-query';
import { handleFileOpen } from 'src/utils/handle-file-open';

const AgreementWrapper = styled.div`
  position: relative;
  min-height: 50vh;
`;

type Props = {
  tenantId: string;
  agreementFile?: string;
  template: AgreementTemplateInput;
  rentId?: string;
  periodIndex?: number;
};

export const LegacyAgreementPreview = ({
  tenantId,
  agreementFile,
  template,
  rentId,
  periodIndex = 0,
}: Props) => {
  const [isDownloading, setIsDownloading] = useState(false);

  const agreementType = useMemo(() => {
    if (!agreementFile) return null;
    if (agreementFile.includes('.docx')) return 'docx';
    return 'pdf';
  }, [agreementFile]);

  const legacyAgreementPath = useMemo(() => {
    if (rentId) return `rent/agreement/${rentId}/${periodIndex}`;
    return buildLegacyAgreementPath(tenantId, template);
  }, [periodIndex, rentId, template, tenantId]);

  const legacyAgreementUrl = useMemo(() => {
    if (rentId) return `${ApiService.url}${legacyAgreementPath}`;
    return buildLegacyAgreementUrl(tenantId, template, ApiService.url);
  }, [legacyAgreementPath, rentId, template, tenantId]);

  const openAgreement = async () => {
    if (Capacitor.isNativePlatform()) {
      setIsDownloading(true);

      try {
        await handleFileOpen(legacyAgreementPath, agreementFile);
      } finally {
        setIsDownloading(false);
      }

      return;
    }

    window.open(legacyAgreementUrl, '_blank', 'noopener,noreferrer');
  };

  if (!agreementFile) {
    return <Alert type="error" text="application.agreementPreviewError" />;
  }

  return (
    <>
      <AgreementWrapper>
        {/* ponytail: no gview — Google can't fetch auth URLs; caused "gview" downloads */}
        {!Capacitor.isNativePlatform() && agreementType === 'pdf' ? (
          <object
            className="rules-embed"
            data={`${legacyAgreementUrl}#toolbar=0&navpanes=0&scrollbar=0`}
            type="application/pdf"
            aria-label="Agreement preview"
          />
        ) : null}
      </AgreementWrapper>
      <ButtonsContainer center>
        <Button
          size="large"
          type="button"
          text="application.click_to_open"
          iconLeft={<SearchZoomIn />}
          disabled={isDownloading}
          onClick={() => void openAgreement()}
        />
      </ButtonsContainer>
    </>
  );
};
